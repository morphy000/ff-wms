-- Integrity and authorization hardening for the first production release.

create or replace function public.assert_bucket_balance(
  p_batch_id uuid,
  p_bucket public.inventory_bucket,
  p_quantity integer
)
returns void language plpgsql security definer set search_path = public as $$
declare available bigint;
begin
  if p_quantity <= 0 then raise exception 'Количество должно быть больше нуля'; end if;

  -- Serialize all stock-changing operations for one batch. Without this lock,
  -- two concurrent requests can both observe the same available balance.
  perform 1 from public.batches where id = p_batch_id for update;
  if not found then raise exception 'Партия не найдена'; end if;

  select case p_bucket
    when 'unpacked' then unpacked
    when 'packed' then packed
    when 'defect' then defect
    when 'shipped' then shipped
    else 0
  end into available
  from public.inventory_balances
  where batch_id = p_batch_id;

  if coalesce(available, 0) < p_quantity then
    raise exception 'Недостаточно товара в выбранном состоянии';
  end if;
end $$;

create or replace function public.prepare_packing_operation()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_product_id uuid; v_tariff_id uuid; v_rate numeric(12,2);
begin
  if not exists (
    select 1 from public.shifts s
    where s.id = new.shift_id and s.worker_id = new.worker_id and s.closed_at is null
  ) then raise exception 'У работника нет выбранной открытой смены'; end if;

  if not exists (
    select 1 from public.batches b
    join public.marketplace_listings ml on ml.id = new.listing_id
    where b.id = new.batch_id and b.client_product_id = ml.client_product_id
  ) then raise exception 'Карточка маркетплейса не относится к товару партии'; end if;

  if new.task_id is not null and not exists (
    select 1 from public.work_tasks t
    where t.id = new.task_id
      and t.worker_id = new.worker_id
      and t.status <> 'cancelled'
      and (t.batch_id is null or t.batch_id = new.batch_id)
      and (t.listing_id is null or t.listing_id = new.listing_id)
      and (t.scheme is null or t.scheme = new.scheme)
  ) then raise exception 'Операция не соответствует выбранному заданию'; end if;

  -- Editing quantity during an open shift must never reprice historic work.
  if tg_op = 'UPDATE' then
    new.tariff_id := old.tariff_id;
    new.rate_snapshot := old.rate_snapshot;
    new.updated_at := now();
    return new;
  end if;

  select cp.product_id into v_product_id
  from public.batches b
  join public.client_products cp on cp.id = b.client_product_id
  where b.id = new.batch_id;

  select t.id, t.price_per_unit into v_tariff_id, v_rate
  from public.tariffs t
  join public.activity_types a on a.id = t.activity_type_id
  where a.code = 'packing'
    and (t.product_id = v_product_id or t.product_id is null)
    and t.effective_from <= now()
    and (t.effective_to is null or t.effective_to > now())
  order by (t.product_id is not null) desc, t.effective_from desc
  limit 1;

  if v_rate is null then raise exception 'Для упаковки этого товара не настроен тариф'; end if;
  new.tariff_id := v_tariff_id;
  new.rate_snapshot := v_rate;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.prepare_work_entry()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_product_id uuid; v_tariff_id uuid; v_rate numeric(12,2);
begin
  if not exists (
    select 1 from public.shifts s
    where s.id = new.shift_id and s.worker_id = new.worker_id and s.closed_at is null
  ) then raise exception 'У работника нет выбранной открытой смены'; end if;

  if new.client_product_id is not null then
    select product_id into v_product_id from public.client_products where id = new.client_product_id;
  end if;
  if new.batch_id is not null and not exists (
    select 1 from public.batches
    where id = new.batch_id and client_product_id = new.client_product_id
  ) then raise exception 'Партия не относится к выбранному товару'; end if;

  if tg_op = 'UPDATE' then
    new.tariff_id := old.tariff_id;
    new.rate_snapshot := old.rate_snapshot;
    new.updated_at := now();
    return new;
  end if;

  select t.id, t.price_per_unit into v_tariff_id, v_rate
  from public.tariffs t
  where t.activity_type_id = new.activity_type_id
    and (t.product_id = v_product_id or t.product_id is null)
    and t.effective_from <= now()
    and (t.effective_to is null or t.effective_to > now())
  order by (t.product_id is not null) desc, t.effective_from desc
  limit 1;

  if v_rate is null then raise exception 'Для этого действия не настроен тариф'; end if;
  new.tariff_id := v_tariff_id;
  new.rate_snapshot := v_rate;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.prepare_defect_record()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_product_id uuid; v_rate numeric(12,2);
begin
  if not exists (
    select 1 from public.shifts s
    where s.id = new.shift_id and s.worker_id = new.worker_id and s.closed_at is null
  ) then raise exception 'У работника нет выбранной открытой смены'; end if;

  if tg_op = 'UPDATE' then
    new.rate_snapshot := old.rate_snapshot;
    new.updated_at := now();
    return new;
  end if;

  select cp.product_id into v_product_id
  from public.batches b
  join public.client_products cp on cp.id = b.client_product_id
  where b.id = new.batch_id;

  select t.price_per_unit into v_rate
  from public.tariffs t
  join public.activity_types a on a.id = t.activity_type_id
  where a.code = 'defect'
    and (t.product_id = v_product_id or t.product_id is null)
    and t.effective_from <= now()
    and (t.effective_to is null or t.effective_to > now())
  order by (t.product_id is not null) desc, t.effective_from desc
  limit 1;

  new.rate_snapshot := coalesce(v_rate, 0);
  new.updated_at := now();
  return new;
end $$;

create or replace function public.confirm_shipment(p_shipment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare line record; actor_role public.app_role;
begin
  actor_role := public.current_app_role();
  if actor_role is null or actor_role not in ('owner', 'manager') then
    raise exception 'Недостаточно прав';
  end if;
  if not exists (
    select 1 from public.shipments where id = p_shipment_id and status = 'draft'
  ) then raise exception 'Черновик отгрузки не найден'; end if;
  if not exists (
    select 1 from public.shipment_lines where shipment_id = p_shipment_id
  ) then raise exception 'В отгрузке нет позиций'; end if;

  for line in select * from public.shipment_lines where shipment_id = p_shipment_id loop
    perform public.assert_bucket_balance(line.batch_id, 'packed', line.quantity);
    insert into public.inventory_ledger(
      batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by
    ) values (
      line.batch_id, 'packed', 'shipped', line.quantity, 'shipment', line.id, auth.uid()
    );
  end loop;

  update public.shipments
  set status = 'confirmed', confirmed_by = auth.uid(), shipped_at = now()
  where id = p_shipment_id;
end $$;

create or replace function public.confirm_receipt(p_receipt_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare line record; new_batch_id uuid;
begin
  if not public.is_management() then raise exception 'Недостаточно прав'; end if;
  if not exists (
    select 1 from public.receipts where id = p_receipt_id and status = 'draft'
  ) then raise exception 'Черновик приёмки не найден'; end if;
  if not exists (
    select 1 from public.receipt_lines where receipt_id = p_receipt_id
  ) then raise exception 'В приёмке нет позиций'; end if;

  for line in select * from public.receipt_lines where receipt_id = p_receipt_id loop
    insert into public.batches(client_product_id, code, received_on, expected_quantity)
    select line.client_product_id, line.batch_code, r.received_on, line.quantity
    from public.receipts r where r.id = p_receipt_id
    returning id into new_batch_id;

    update public.receipt_lines set batch_id = new_batch_id where id = line.id;
    insert into public.inventory_ledger(
      batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by
    ) values (
      new_batch_id, 'outside', 'unpacked', line.quantity, 'receipt', line.id, auth.uid()
    );
  end loop;

  update public.receipts
  set status = 'confirmed', confirmed_by = auth.uid(), confirmed_at = now()
  where id = p_receipt_id;
end $$;

create or replace function public.replace_tariff(
  p_activity_type_id uuid,
  p_product_id uuid,
  p_price numeric
)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_tariff_id uuid;
begin
  if not public.is_management() then raise exception 'Недостаточно прав'; end if;
  if p_price < 0 then raise exception 'Тариф не может быть отрицательным'; end if;
  if not exists (
    select 1 from public.activity_types where id = p_activity_type_id and is_active
  ) then raise exception 'Действие не найдено'; end if;
  if p_product_id is not null and not exists (
    select 1 from public.product_catalog where id = p_product_id and is_active
  ) then raise exception 'Товар не найден'; end if;

  update public.tariffs
  set effective_to = now()
  where activity_type_id = p_activity_type_id
    and product_id is not distinct from p_product_id
    and effective_to is null;

  insert into public.tariffs(
    activity_type_id, product_id, price_per_unit, created_by
  ) values (
    p_activity_type_id, p_product_id, p_price, auth.uid()
  ) returning id into new_tariff_id;
  return new_tariff_id;
end $$;

create or replace function public.request_batch_reconciliation(p_batch_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare actor_role public.app_role; balance record; actual_quantity bigint;
begin
  actor_role := public.current_app_role();
  if actor_role is null or actor_role not in ('owner', 'manager', 'worker') then
    raise exception 'Недостаточно прав';
  end if;
  perform 1 from public.batches where id = p_batch_id and status = 'open' for update;
  if not found then raise exception 'Открытая партия не найдена'; end if;
  select * into balance from public.inventory_balances where batch_id = p_batch_id;
  if coalesce(balance.unpacked, 0) <> 0 then
    raise exception 'Сначала упакуйте или скорректируйте весь неупакованный остаток партии';
  end if;
  actual_quantity := coalesce(balance.packed, 0) + coalesce(balance.defect, 0) + coalesce(balance.shipped, 0);
  update public.batches
  set status = 'reconciling', confirmed_quantity = actual_quantity,
      note = concat_ws(E'\n', note, 'Передано на сверку остатков')
  where id = p_batch_id;
end $$;

create or replace function public.validate_task_dimensions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.batch_id is not null and (
    new.client_product_id is null or not exists (
      select 1 from public.batches b
      where b.id = new.batch_id and b.client_product_id = new.client_product_id
    )
  ) then raise exception 'Партия не относится к товару задания'; end if;
  if new.listing_id is not null and (
    new.client_product_id is null or not exists (
      select 1 from public.marketplace_listings ml
      where ml.id = new.listing_id and ml.client_product_id = new.client_product_id
    )
  ) then raise exception 'Карточка не относится к товару задания'; end if;
  return new;
end $$;

drop trigger if exists validate_task_before_write on public.work_tasks;
create trigger validate_task_before_write
before insert or update on public.work_tasks for each row
execute function public.validate_task_dimensions();

create or replace function public.sync_packing_task_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare target_task_id uuid; done_quantity bigint; planned integer;
begin
  for target_task_id in
    select distinct task_id from (
      select case when tg_op <> 'DELETE' then new.task_id end as task_id
      union all
      select case when tg_op <> 'INSERT' then old.task_id end
    ) ids where task_id is not null
  loop
    select planned_quantity into planned from public.work_tasks where id = target_task_id;
    select coalesce(sum(quantity), 0) into done_quantity
    from public.packing_operations where task_id = target_task_id;
    update public.work_tasks
    set status = case
      when status = 'cancelled' then status
      when done_quantity = 0 then 'planned'::public.task_status
      when planned is not null and done_quantity >= planned then 'done'::public.task_status
      else 'in_progress'::public.task_status
    end
    where id = target_task_id;
  end loop;
  return coalesce(new, old);
end $$;

drop trigger if exists sync_task_after_packing on public.packing_operations;
create trigger sync_task_after_packing
after insert or update or delete on public.packing_operations for each row
execute function public.sync_packing_task_status();

create or replace function public.prevent_locked_document_line_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare parent_status public.document_status;
begin
  if tg_table_name = 'shipment_lines' then
    select status into parent_status from public.shipments
    where id = coalesce(new.shipment_id, old.shipment_id);
  else
    select status into parent_status from public.receipts
    where id = coalesce(new.receipt_id, old.receipt_id);
  end if;
  if parent_status <> 'draft' then
    raise exception 'Позиции подтверждённого или отменённого документа менять нельзя';
  end if;
  return coalesce(new, old);
end $$;

create or replace function public.protect_shift_lifecycle()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.closed_at is not null then
    raise exception 'Закрытую смену нельзя снова открыть или изменить';
  end if;

  if not public.is_management() then
    if tg_op = 'INSERT' then
      new.worker_id := auth.uid();
      new.opened_at := now();
      new.closed_at := null;
      new.forced_closed_by := null;
    else
      new.worker_id := old.worker_id;
      new.opened_at := old.opened_at;
      new.forced_closed_by := old.forced_closed_by;
      if new.closed_at is not null then new.closed_at := now(); end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists protect_shift_before_write on public.shifts;
create trigger protect_shift_before_write
before insert or update on public.shifts for each row
execute function public.protect_shift_lifecycle();

drop trigger if exists protect_shipment_line_delete on public.shipment_lines;
create trigger protect_shipment_line_delete
before delete on public.shipment_lines for each row
execute function public.prevent_locked_document_line_change();

drop trigger if exists protect_receipt_line_delete on public.receipt_lines;
create trigger protect_receipt_line_delete
before delete on public.receipt_lines for each row
execute function public.prevent_locked_document_line_change();

alter table public.shipments
  drop constraint if exists shipment_address_not_blank,
  add constraint shipment_address_not_blank check (length(trim(warehouse_address)) > 0);
alter table public.defect_records
  drop constraint if exists defect_reason_not_blank,
  add constraint defect_reason_not_blank check (length(trim(reason)) > 0);
alter table public.service_adjustments
  drop constraint if exists service_reason_not_blank,
  add constraint service_reason_not_blank check (length(trim(reason)) > 0);

-- Managers can manage workers and client accounts, but cannot promote anyone,
-- edit owners/managers, or elevate their own role.
drop policy if exists management_all_profiles on public.profiles;
create policy management_reads_profiles on public.profiles for select
  using (public.is_management());
create policy owner_writes_profiles on public.profiles for all
  using (public.current_app_role() = 'owner')
  with check (public.current_app_role() = 'owner');
create policy manager_inserts_operational_profiles on public.profiles for insert
  with check (public.current_app_role() = 'manager' and role in ('worker', 'client'));
create policy manager_updates_operational_profiles on public.profiles for update
  using (public.current_app_role() = 'manager' and role in ('worker', 'client'))
  with check (public.current_app_role() = 'manager' and role in ('worker', 'client'));
create policy manager_deletes_operational_profiles on public.profiles for delete
  using (public.current_app_role() = 'manager' and role in ('worker', 'client'));

-- A worker may create and close only their own current shift. Closed shifts are
-- immutable even when calling Supabase directly outside the application UI.
drop policy if exists shifts_worker_self on public.shifts;
create policy shifts_worker_read_self on public.shifts for select
  using (worker_id = auth.uid());
create policy shifts_worker_insert_self on public.shifts for insert
  with check (worker_id = auth.uid() and closed_at is null and forced_closed_by is null);
create policy shifts_worker_close_self on public.shifts for update
  using (worker_id = auth.uid() and closed_at is null)
  with check (worker_id = auth.uid() and closed_at is not null and forced_closed_by is null);

-- Client accounts are intentionally limited to their own stock summary. They
-- must not be able to enumerate the global catalog or warehouse wage rates.
drop policy if exists catalog_authenticated_read on public.product_catalog;
create policy catalog_worker_read on public.product_catalog for select
  using (public.current_app_role() = 'worker');
create policy catalog_client_scoped_read on public.product_catalog for select
  using (
    public.current_app_role() = 'client' and exists (
      select 1 from public.client_products cp
      where cp.product_id = product_catalog.id and cp.client_id = public.current_client_id()
    )
  );
create policy clients_worker_read on public.clients for select
  using (public.current_app_role() = 'worker');
drop policy if exists activity_types_authenticated_read on public.activity_types;
create policy activity_types_worker_read on public.activity_types for select
  using (public.current_app_role() = 'worker');
drop policy if exists tariffs_authenticated_read on public.tariffs;
create policy tariffs_worker_read on public.tariffs for select
  using (public.current_app_role() = 'worker');

-- Service corrections are immutable. Reversal is a new opposite correction.
drop policy if exists service_management_all on public.service_adjustments;
create policy service_management_read on public.service_adjustments for select
  using (public.is_management());
create policy service_management_insert on public.service_adjustments for insert
  with check (public.is_management() and created_by = auth.uid());

-- Audit all operational and reference data, not only stock movements.
drop trigger if exists audit_clients on public.clients;
create trigger audit_clients after insert or update or delete on public.clients
for each row execute function public.audit_row_change();
drop trigger if exists audit_profiles on public.profiles;
create trigger audit_profiles after insert or update or delete on public.profiles
for each row execute function public.audit_row_change();
drop trigger if exists audit_products on public.product_catalog;
create trigger audit_products after insert or update or delete on public.product_catalog
for each row execute function public.audit_row_change();
drop trigger if exists audit_client_products on public.client_products;
create trigger audit_client_products after insert or update or delete on public.client_products
for each row execute function public.audit_row_change();
drop trigger if exists audit_listings on public.marketplace_listings;
create trigger audit_listings after insert or update or delete on public.marketplace_listings
for each row execute function public.audit_row_change();
drop trigger if exists audit_tariffs on public.tariffs;
create trigger audit_tariffs after insert or update or delete on public.tariffs
for each row execute function public.audit_row_change();
drop trigger if exists audit_shifts on public.shifts;
create trigger audit_shifts after insert or update or delete on public.shifts
for each row execute function public.audit_row_change();
drop trigger if exists audit_tasks on public.work_tasks;
create trigger audit_tasks after insert or update or delete on public.work_tasks
for each row execute function public.audit_row_change();
drop trigger if exists audit_receipts on public.receipts;
create trigger audit_receipts after insert or update or delete on public.receipts
for each row execute function public.audit_row_change();
drop trigger if exists audit_receipt_lines on public.receipt_lines;
create trigger audit_receipt_lines after insert or update or delete on public.receipt_lines
for each row execute function public.audit_row_change();
drop trigger if exists audit_shipment_lines on public.shipment_lines;
create trigger audit_shipment_lines after insert or update or delete on public.shipment_lines
for each row execute function public.audit_row_change();

-- Security-definer routines must not remain executable by PUBLIC.
revoke execute on function public.confirm_shipment(uuid) from public;
revoke execute on function public.cancel_shipment(uuid) from public;
revoke execute on function public.confirm_receipt(uuid) from public;
revoke execute on function public.cancel_receipt(uuid) from public;
revoke execute on function public.close_batch(uuid, integer) from public;
revoke execute on function public.client_inventory_summary() from public;
revoke execute on function public.current_app_role() from public;
revoke execute on function public.current_client_id() from public;
revoke execute on function public.is_management() from public;
revoke execute on function public.replace_tariff(uuid, uuid, numeric) from public;
revoke execute on function public.request_batch_reconciliation(uuid) from public;

grant execute on function public.confirm_shipment(uuid) to authenticated;
grant execute on function public.cancel_shipment(uuid) to authenticated;
grant execute on function public.confirm_receipt(uuid) to authenticated;
grant execute on function public.cancel_receipt(uuid) to authenticated;
grant execute on function public.close_batch(uuid, integer) to authenticated;
grant execute on function public.client_inventory_summary() to authenticated;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.current_client_id() to authenticated;
grant execute on function public.is_management() to authenticated;
grant execute on function public.replace_tariff(uuid, uuid, numeric) to authenticated;
grant execute on function public.request_batch_reconciliation(uuid) to authenticated;
