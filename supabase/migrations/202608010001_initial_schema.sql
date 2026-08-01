create extension if not exists pgcrypto;

create type public.app_role as enum ('owner', 'manager', 'worker', 'client');
create type public.marketplace as enum ('wb', 'ozon', 'yandex_market');
create type public.fulfillment_scheme as enum ('fbo', 'fbs');
create type public.document_status as enum ('draft', 'confirmed', 'cancelled');
create type public.batch_status as enum ('open', 'reconciling', 'closed');
create type public.inventory_bucket as enum ('outside', 'unpacked', 'packed', 'defect', 'shipped');
create type public.task_status as enum ('planned', 'in_progress', 'done', 'cancelled');

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.app_role not null default 'worker',
  client_id uuid references public.clients(id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_role_link check ((role = 'client') = (client_id is not null))
);

create table public.product_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  unit text not null default 'шт.' check (unit = 'шт.'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.client_products (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete restrict,
  product_id uuid not null references public.product_catalog(id) on delete restrict,
  display_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (client_id, product_id)
);

create table public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  client_product_id uuid not null references public.client_products(id) on delete cascade,
  marketplace public.marketplace not null,
  article text not null,
  label text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (client_product_id, marketplace, article)
);

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  client_product_id uuid not null references public.client_products(id) on delete restrict,
  code text not null,
  received_on date not null default current_date,
  expected_quantity integer check (expected_quantity is null or expected_quantity >= 0),
  confirmed_quantity integer check (confirmed_quantity is null or confirmed_quantity >= 0),
  variance integer generated always as (
    case when confirmed_quantity is null or expected_quantity is null then null else confirmed_quantity - expected_quantity end
  ) stored,
  status public.batch_status not null default 'open',
  note text,
  closed_at timestamptz,
  closed_by uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (client_product_id, code)
);

create table public.activity_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  affects_inventory boolean not null default false,
  is_active boolean not null default true
);

create table public.tariffs (
  id uuid primary key default gen_random_uuid(),
  activity_type_id uuid not null references public.activity_types(id) on delete restrict,
  product_id uuid references public.product_catalog(id) on delete restrict,
  price_per_unit numeric(12,2) not null check (price_per_unit >= 0),
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_by uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint valid_tariff_period check (effective_to is null or effective_to > effective_from)
);

create unique index tariffs_one_current_rate
  on public.tariffs (activity_type_id, coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where effective_to is null;

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.profiles(id) on delete restrict,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  forced_closed_by uuid references public.profiles(id) on delete restrict,
  note text,
  created_at timestamptz not null default now(),
  constraint valid_shift_period check (closed_at is null or closed_at >= opened_at)
);

create unique index shifts_one_open_per_worker on public.shifts(worker_id) where closed_at is null;

create table public.work_tasks (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.profiles(id) on delete restrict,
  assigned_by uuid not null references public.profiles(id) on delete restrict,
  client_product_id uuid references public.client_products(id) on delete restrict,
  batch_id uuid references public.batches(id) on delete restrict,
  listing_id uuid references public.marketplace_listings(id) on delete restrict,
  scheme public.fulfillment_scheme,
  planned_quantity integer check (planned_quantity is null or planned_quantity > 0),
  due_on date not null,
  priority smallint not null default 1 check (priority between 1 and 3),
  status public.task_status not null default 'planned',
  comment text,
  created_at timestamptz not null default now()
);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete restrict,
  status public.document_status not null default 'draft',
  received_on date not null default current_date,
  note text,
  attachments jsonb not null default '[]'::jsonb,
  created_by uuid not null references public.profiles(id) on delete restrict,
  confirmed_by uuid references public.profiles(id) on delete restrict,
  confirmed_at timestamptz,
  cancelled_by uuid references public.profiles(id) on delete restrict,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.receipt_lines (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  client_product_id uuid not null references public.client_products(id) on delete restrict,
  batch_code text not null,
  quantity integer not null check (quantity > 0),
  batch_id uuid references public.batches(id) on delete restrict,
  unique (receipt_id, client_product_id, batch_code)
);

create table public.packing_operations (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete restrict,
  worker_id uuid not null references public.profiles(id) on delete restrict,
  batch_id uuid not null references public.batches(id) on delete restrict,
  listing_id uuid not null references public.marketplace_listings(id) on delete restrict,
  scheme public.fulfillment_scheme not null,
  quantity integer not null check (quantity > 0),
  tariff_id uuid references public.tariffs(id) on delete restrict,
  rate_snapshot numeric(12,2) not null check (rate_snapshot >= 0),
  task_id uuid references public.work_tasks(id) on delete set null,
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.work_entries (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete restrict,
  worker_id uuid not null references public.profiles(id) on delete restrict,
  activity_type_id uuid not null references public.activity_types(id) on delete restrict,
  client_product_id uuid references public.client_products(id) on delete restrict,
  batch_id uuid references public.batches(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  tariff_id uuid references public.tariffs(id) on delete restrict,
  rate_snapshot numeric(12,2) not null default 0 check (rate_snapshot >= 0),
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.defect_records (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete restrict,
  worker_id uuid not null references public.profiles(id) on delete restrict,
  batch_id uuid not null references public.batches(id) on delete restrict,
  source_bucket public.inventory_bucket not null default 'unpacked' check (source_bucket in ('unpacked', 'packed')),
  quantity integer not null check (quantity > 0),
  reason text not null,
  attachments jsonb not null default '[]'::jsonb,
  rate_snapshot numeric(12,2) not null default 0 check (rate_snapshot >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete restrict,
  marketplace public.marketplace not null,
  status public.document_status not null default 'draft',
  warehouse_address text not null,
  planned_on date not null,
  shipped_at timestamptz,
  created_by uuid not null references public.profiles(id) on delete restrict,
  confirmed_by uuid references public.profiles(id) on delete restrict,
  cancelled_by uuid references public.profiles(id) on delete restrict,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.shipment_lines (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete restrict,
  listing_id uuid not null references public.marketplace_listings(id) on delete restrict,
  scheme public.fulfillment_scheme not null,
  quantity integer not null check (quantity > 0)
);

create table public.inventory_ledger (
  id bigint generated always as identity primary key,
  batch_id uuid not null references public.batches(id) on delete restrict,
  from_bucket public.inventory_bucket not null,
  to_bucket public.inventory_bucket not null,
  quantity integer not null check (quantity > 0),
  source_type text not null,
  source_id uuid not null,
  created_by uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint inventory_bucket_changed check (from_bucket <> to_bucket),
  unique (source_type, source_id, batch_id, from_bucket, to_bucket)
);

create index inventory_ledger_batch_created on public.inventory_ledger(batch_id, created_at);
create index packing_operations_worker_created on public.packing_operations(worker_id, created_at);
create index work_entries_worker_created on public.work_entries(worker_id, created_at);
create index batches_client_product_received on public.batches(client_product_id, received_on);

create table public.service_adjustments (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete restrict,
  bucket public.inventory_bucket not null check (bucket in ('unpacked', 'packed', 'defect')),
  quantity_delta integer not null check (quantity_delta <> 0),
  reason text not null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  reversed_adjustment_id uuid references public.service_adjustments(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id text not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data jsonb,
  new_data jsonb,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create or replace function public.current_app_role()
returns public.app_role language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

create or replace function public.is_management()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.current_app_role() in ('owner', 'manager'), false) $$;

create or replace function public.current_client_id()
returns uuid language sql stable security definer set search_path = public
as $$ select client_id from public.profiles where id = auth.uid() $$;

create or replace view public.inventory_balances with (security_invoker = true) as
with movements as (
  select batch_id, to_bucket as bucket, quantity::bigint as delta from public.inventory_ledger
  union all
  select batch_id, from_bucket as bucket, -quantity::bigint as delta from public.inventory_ledger
)
select
  b.id as batch_id,
  b.client_product_id,
  coalesce(sum(delta) filter (where bucket = 'unpacked'), 0)::bigint as unpacked,
  coalesce(sum(delta) filter (where bucket = 'packed'), 0)::bigint as packed,
  coalesce(sum(delta) filter (where bucket = 'defect'), 0)::bigint as defect,
  coalesce(sum(delta) filter (where bucket = 'shipped'), 0)::bigint as shipped,
  coalesce(sum(delta) filter (where bucket in ('unpacked', 'packed', 'defect')), 0)::bigint as physical_on_site
from public.batches b left join movements m on m.batch_id = b.id
group by b.id, b.client_product_id;

create or replace function public.assert_bucket_balance(p_batch_id uuid, p_bucket public.inventory_bucket, p_quantity integer)
returns void language plpgsql security definer set search_path = public as $$
declare available bigint;
begin
  select case p_bucket when 'unpacked' then unpacked when 'packed' then packed when 'defect' then defect else 0 end
    into available from public.inventory_balances where batch_id = p_batch_id;
  if coalesce(available, 0) < p_quantity then raise exception 'Недостаточно товара в выбранном состоянии'; end if;
end $$;

create or replace function public.after_packaging_ledger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.assert_bucket_balance(new.batch_id, 'unpacked', new.quantity);
    insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by)
    values (new.batch_id, 'unpacked', 'packed', new.quantity, 'packing', new.id, new.worker_id);
    return new;
  elsif tg_op = 'UPDATE' then
    if new.batch_id <> old.batch_id then raise exception 'У записи упаковки нельзя менять партию; удалите её и создайте новую'; end if;
    if new.quantity > old.quantity then perform public.assert_bucket_balance(new.batch_id, 'unpacked', new.quantity - old.quantity); end if;
    update public.inventory_ledger set quantity = new.quantity where source_type = 'packing' and source_id = new.id;
    return new;
  else
    delete from public.inventory_ledger where source_type = 'packing' and source_id = old.id;
    return old;
  end if;
end $$;
create trigger packing_to_ledger after insert or update or delete on public.packing_operations for each row execute function public.after_packaging_ledger();

create or replace function public.prepare_packing_operation()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_product_id uuid; v_tariff_id uuid; v_rate numeric(12,2);
begin
  if not exists (select 1 from public.shifts s where s.id = new.shift_id and s.worker_id = new.worker_id and s.closed_at is null)
    then raise exception 'У работника нет выбранной открытой смены'; end if;
  if not exists (
    select 1 from public.batches b
    join public.marketplace_listings ml on ml.id = new.listing_id
    where b.id = new.batch_id and b.client_product_id = ml.client_product_id
  ) then raise exception 'Карточка маркетплейса не относится к товару партии'; end if;
  select cp.product_id into v_product_id from public.batches b join public.client_products cp on cp.id = b.client_product_id where b.id = new.batch_id;
  select t.id, t.price_per_unit into v_tariff_id, v_rate
  from public.tariffs t join public.activity_types a on a.id = t.activity_type_id
  where a.code = 'packing' and (t.product_id = v_product_id or t.product_id is null)
    and t.effective_from <= now() and (t.effective_to is null or t.effective_to > now())
  order by (t.product_id is not null) desc, t.effective_from desc limit 1;
  if v_rate is null then raise exception 'Для упаковки этого товара не настроен тариф'; end if;
  new.tariff_id := v_tariff_id; new.rate_snapshot := v_rate; new.updated_at := now();
  return new;
end $$;
create trigger prepare_packing before insert or update on public.packing_operations for each row execute function public.prepare_packing_operation();

create or replace function public.prepare_work_entry()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_product_id uuid; v_tariff_id uuid; v_rate numeric(12,2);
begin
  if not exists (select 1 from public.shifts s where s.id = new.shift_id and s.worker_id = new.worker_id and s.closed_at is null)
    then raise exception 'У работника нет выбранной открытой смены'; end if;
  if new.client_product_id is not null then select product_id into v_product_id from public.client_products where id = new.client_product_id; end if;
  if new.batch_id is not null and not exists (select 1 from public.batches where id = new.batch_id and client_product_id = new.client_product_id)
    then raise exception 'Партия не относится к выбранному товару'; end if;
  select t.id, t.price_per_unit into v_tariff_id, v_rate from public.tariffs t
  where t.activity_type_id = new.activity_type_id and (t.product_id = v_product_id or t.product_id is null)
    and t.effective_from <= now() and (t.effective_to is null or t.effective_to > now())
  order by (t.product_id is not null) desc, t.effective_from desc limit 1;
  if v_rate is null then raise exception 'Для этого действия не настроен тариф'; end if;
  new.tariff_id := v_tariff_id; new.rate_snapshot := v_rate; new.updated_at := now();
  return new;
end $$;
create trigger prepare_generic_work before insert or update on public.work_entries for each row execute function public.prepare_work_entry();

create or replace function public.after_defect_ledger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.assert_bucket_balance(new.batch_id, new.source_bucket, new.quantity);
    insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by)
    values (new.batch_id, new.source_bucket, 'defect', new.quantity, 'defect', new.id, new.worker_id);
    return new;
  elsif tg_op = 'UPDATE' then
    if new.batch_id <> old.batch_id or new.source_bucket <> old.source_bucket then raise exception 'У записи брака нельзя менять партию или исходное состояние'; end if;
    if new.quantity > old.quantity then perform public.assert_bucket_balance(new.batch_id, new.source_bucket, new.quantity - old.quantity); end if;
    update public.inventory_ledger set quantity = new.quantity where source_type = 'defect' and source_id = new.id;
    return new;
  else
    delete from public.inventory_ledger where source_type = 'defect' and source_id = old.id;
    return old;
  end if;
end $$;
create trigger defect_to_ledger after insert or update or delete on public.defect_records for each row execute function public.after_defect_ledger();

create or replace function public.prepare_defect_record()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_product_id uuid; v_rate numeric(12,2);
begin
  if not exists (select 1 from public.shifts s where s.id = new.shift_id and s.worker_id = new.worker_id and s.closed_at is null)
    then raise exception 'У работника нет выбранной открытой смены'; end if;
  select cp.product_id into v_product_id from public.batches b join public.client_products cp on cp.id = b.client_product_id where b.id = new.batch_id;
  select t.price_per_unit into v_rate
  from public.tariffs t join public.activity_types a on a.id = t.activity_type_id
  where a.code = 'defect' and (t.product_id = v_product_id or t.product_id is null)
    and t.effective_from <= now() and (t.effective_to is null or t.effective_to > now())
  order by (t.product_id is not null) desc, t.effective_from desc limit 1;
  new.rate_snapshot := coalesce(v_rate, 0); new.updated_at := now();
  return new;
end $$;
create trigger prepare_defect before insert or update on public.defect_records for each row execute function public.prepare_defect_record();

create or replace function public.after_service_adjustment_ledger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.quantity_delta < 0 then perform public.assert_bucket_balance(new.batch_id, new.bucket, abs(new.quantity_delta)); end if;
  insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by)
  values (new.batch_id,
    case when new.quantity_delta > 0 then 'outside'::public.inventory_bucket else new.bucket end,
    case when new.quantity_delta > 0 then new.bucket else 'outside'::public.inventory_bucket end,
    abs(new.quantity_delta), 'service', new.id, new.created_by);
  return new;
end $$;
create trigger service_to_ledger after insert on public.service_adjustments for each row execute function public.after_service_adjustment_ledger();

create or replace function public.confirm_shipment(p_shipment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare line record; actor_role public.app_role;
begin
  actor_role := public.current_app_role();
  if actor_role not in ('owner', 'manager') then raise exception 'Недостаточно прав'; end if;
  if not exists (select 1 from public.shipments where id = p_shipment_id and status = 'draft') then raise exception 'Черновик отгрузки не найден'; end if;
  for line in select * from public.shipment_lines where shipment_id = p_shipment_id loop
    perform public.assert_bucket_balance(line.batch_id, 'packed', line.quantity);
    insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by)
    values (line.batch_id, 'packed', 'shipped', line.quantity, 'shipment', line.id, auth.uid());
  end loop;
  update public.shipments set status = 'confirmed', confirmed_by = auth.uid(), shipped_at = now() where id = p_shipment_id;
end $$;

create or replace function public.validate_shipment_line()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.shipments s
    join public.batches b on b.id = new.batch_id
    join public.client_products cp on cp.id = b.client_product_id
    join public.marketplace_listings ml on ml.id = new.listing_id and ml.client_product_id = cp.id
    where s.id = new.shipment_id and s.status = 'draft' and s.client_id = cp.client_id and s.marketplace = ml.marketplace
  ) then raise exception 'Позиция не соответствует клиенту или маркетплейсу отгрузки'; end if;
  return new;
end $$;
create trigger validate_shipment_line_before_write before insert or update on public.shipment_lines for each row execute function public.validate_shipment_line();

create or replace function public.validate_receipt_line()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.receipts r join public.client_products cp on cp.id = new.client_product_id
    where r.id = new.receipt_id and r.status = 'draft' and r.client_id = cp.client_id
  ) then raise exception 'Товар не принадлежит клиенту приёмки или приёмка уже подтверждена'; end if;
  return new;
end $$;
create trigger validate_receipt_line_before_write before insert or update on public.receipt_lines for each row execute function public.validate_receipt_line();

create or replace function public.close_batch(p_batch_id uuid, p_confirmed_quantity integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_management() then raise exception 'Недостаточно прав'; end if;
  if p_confirmed_quantity < 0 then raise exception 'Количество не может быть отрицательным'; end if;
  update public.batches set confirmed_quantity = p_confirmed_quantity, status = 'closed', closed_at = now(), closed_by = auth.uid()
  where id = p_batch_id and status <> 'closed';
  if not found then raise exception 'Открытая партия не найдена'; end if;
end $$;

create or replace view public.salary_entries with (security_invoker = true) as
select id, worker_id, shift_id, 'packing'::text as source_type, quantity, rate_snapshot, quantity * rate_snapshot as amount, created_at from public.packing_operations
union all
select id, worker_id, shift_id, 'defect'::text, quantity, rate_snapshot, quantity * rate_snapshot, created_at from public.defect_records
union all
select id, worker_id, shift_id, 'work'::text, quantity, rate_snapshot, quantity * rate_snapshot, created_at from public.work_entries;

create or replace function public.cancel_shipment(p_shipment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare line record;
begin
  if not public.is_management() then raise exception 'Недостаточно прав'; end if;
  if not exists (select 1 from public.shipments where id = p_shipment_id and status = 'confirmed') then raise exception 'Подтверждённая отгрузка не найдена'; end if;
  for line in select * from public.shipment_lines where shipment_id = p_shipment_id loop
    perform public.assert_bucket_balance(line.batch_id, 'shipped', line.quantity);
    insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by)
    values (line.batch_id, 'shipped', 'packed', line.quantity, 'shipment_cancel', line.id, auth.uid());
  end loop;
  update public.shipments set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now() where id = p_shipment_id;
end $$;

create or replace function public.confirm_receipt(p_receipt_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare line record; new_batch_id uuid;
begin
  if not public.is_management() then raise exception 'Недостаточно прав'; end if;
  if not exists (select 1 from public.receipts where id = p_receipt_id and status = 'draft') then raise exception 'Черновик приёмки не найден'; end if;
  for line in select * from public.receipt_lines where receipt_id = p_receipt_id loop
    insert into public.batches(client_product_id, code, received_on, expected_quantity)
    select line.client_product_id, line.batch_code, r.received_on, line.quantity from public.receipts r where r.id = p_receipt_id
    returning id into new_batch_id;
    update public.receipt_lines set batch_id = new_batch_id where id = line.id;
    insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by)
    values (new_batch_id, 'outside', 'unpacked', line.quantity, 'receipt', line.id, auth.uid());
  end loop;
  update public.receipts set status = 'confirmed', confirmed_by = auth.uid(), confirmed_at = now() where id = p_receipt_id;
end $$;

create or replace function public.cancel_receipt(p_receipt_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare line record; bal record; take_qty bigint; remaining bigint;
begin
  if not public.is_management() then raise exception 'Недостаточно прав'; end if;
  if not exists (select 1 from public.receipts where id = p_receipt_id and status = 'confirmed') then raise exception 'Подтверждённая приёмка не найдена'; end if;
  for line in select * from public.receipt_lines where receipt_id = p_receipt_id and batch_id is not null loop
    select * into bal from public.inventory_balances where batch_id = line.batch_id;
    remaining := line.quantity;
    take_qty := least(remaining, greatest(bal.unpacked, 0));
    if take_qty > 0 then insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by) values (line.batch_id, 'unpacked', 'outside', take_qty, 'receipt_cancel', line.id, auth.uid()); end if;
    remaining := remaining - take_qty;
    take_qty := least(remaining, greatest(bal.packed, 0));
    if take_qty > 0 then insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by) values (line.batch_id, 'packed', 'outside', take_qty, 'receipt_cancel', line.id, auth.uid()); end if;
    remaining := remaining - take_qty;
    take_qty := least(remaining, greatest(bal.defect, 0));
    if take_qty > 0 then insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by) values (line.batch_id, 'defect', 'outside', take_qty, 'receipt_cancel', line.id, auth.uid()); end if;
    remaining := remaining - take_qty;
    take_qty := least(remaining, greatest(bal.shipped, 0));
    if take_qty > 0 then insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id, created_by) values (line.batch_id, 'shipped', 'outside', take_qty, 'receipt_cancel', line.id, auth.uid()); end if;
    update public.batches set status = 'closed', closed_at = now(), closed_by = auth.uid(), note = concat_ws(E'\n', note, 'Приёмка отменена') where id = line.batch_id;
  end loop;
  update public.receipts set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now() where id = p_receipt_id;
end $$;

create or replace function public.client_inventory_summary()
returns table(client_product_id uuid, product_name text, physical_on_site bigint, unpacked bigint, packed bigint, defect bigint)
language sql stable security definer set search_path = public as $$
  select cp.id, coalesce(cp.display_name, pc.name), sum(ib.physical_on_site), sum(ib.unpacked), sum(ib.packed), sum(ib.defect)
  from public.client_products cp join public.product_catalog pc on pc.id = cp.product_id
  left join public.inventory_balances ib on ib.client_product_id = cp.id
  where cp.client_id = public.current_client_id()
  group by cp.id, coalesce(cp.display_name, pc.name)
$$;

create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log(table_name, record_id, action, old_data, new_data, actor_id)
  values (tg_table_name, coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id'), tg_op,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end, auth.uid());
  return coalesce(new, old);
end $$;

create trigger audit_batches after insert or update or delete on public.batches for each row execute function public.audit_row_change();
create trigger audit_packing after insert or update or delete on public.packing_operations for each row execute function public.audit_row_change();
create trigger audit_work_entries after insert or update or delete on public.work_entries for each row execute function public.audit_row_change();
create trigger audit_defects after insert or update or delete on public.defect_records for each row execute function public.audit_row_change();
create trigger audit_shipments after insert or update or delete on public.shipments for each row execute function public.audit_row_change();
create trigger audit_service after insert or update or delete on public.service_adjustments for each row execute function public.audit_row_change();

insert into public.activity_types(code, name, affects_inventory) values
  ('packing', 'Упаковка', true), ('receipt', 'Приёмка', true),
  ('labeling', 'Маркировка', false), ('assembly', 'Сборка', false),
  ('defect', 'Фиксация брака', true);

alter table public.clients enable row level security;
alter table public.profiles enable row level security;
alter table public.product_catalog enable row level security;
alter table public.client_products enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.batches enable row level security;
alter table public.activity_types enable row level security;
alter table public.tariffs enable row level security;
alter table public.shifts enable row level security;
alter table public.work_tasks enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_lines enable row level security;
alter table public.packing_operations enable row level security;
alter table public.work_entries enable row level security;
alter table public.defect_records enable row level security;
alter table public.shipments enable row level security;
alter table public.shipment_lines enable row level security;
alter table public.inventory_ledger enable row level security;
alter table public.service_adjustments enable row level security;
alter table public.audit_log enable row level security;

create policy management_all_clients on public.clients for all using (public.is_management()) with check (public.is_management());
create policy client_reads_self on public.clients for select using (id = public.current_client_id());
create policy management_all_profiles on public.profiles for all using (public.is_management()) with check (public.is_management());
create policy profile_reads_self on public.profiles for select using (id = auth.uid());
create policy catalog_authenticated_read on public.product_catalog for select to authenticated using (true);
create policy catalog_management_write on public.product_catalog for all using (public.is_management()) with check (public.is_management());
create policy client_products_management_all on public.client_products for all using (public.is_management()) with check (public.is_management());
create policy client_products_scoped_read on public.client_products for select using (client_id = public.current_client_id() or public.current_app_role() = 'worker');
create policy listings_management_all on public.marketplace_listings for all using (public.is_management()) with check (public.is_management());
create policy listings_worker_read on public.marketplace_listings for select using (public.current_app_role() = 'worker');
create policy batches_management_all on public.batches for all using (public.is_management()) with check (public.is_management());
create policy batches_worker_read on public.batches for select using (public.current_app_role() = 'worker');
create policy activity_types_authenticated_read on public.activity_types for select to authenticated using (true);
create policy activity_types_management_write on public.activity_types for all using (public.is_management()) with check (public.is_management());
create policy tariffs_authenticated_read on public.tariffs for select to authenticated using (true);
create policy tariffs_management_write on public.tariffs for all using (public.is_management()) with check (public.is_management());
create policy shifts_management_all on public.shifts for all using (public.is_management()) with check (public.is_management());
create policy shifts_worker_self on public.shifts for all using (worker_id = auth.uid()) with check (worker_id = auth.uid());
create policy tasks_management_all on public.work_tasks for all using (public.is_management()) with check (public.is_management());
create policy tasks_worker_read on public.work_tasks for select using (worker_id = auth.uid());
create policy documents_management_receipts on public.receipts for all using (public.is_management()) with check (public.is_management());
create policy documents_management_receipt_lines on public.receipt_lines for all using (public.is_management()) with check (public.is_management());
create policy packing_management_all on public.packing_operations for all using (public.is_management()) with check (public.is_management());
create policy packing_worker_read on public.packing_operations for select using (worker_id = auth.uid());
create policy packing_worker_insert on public.packing_operations for insert with check (worker_id = auth.uid() and exists (select 1 from public.shifts s where s.id = shift_id and s.closed_at is null));
create policy packing_worker_update on public.packing_operations for update using (worker_id = auth.uid() and exists (select 1 from public.shifts s where s.id = shift_id and s.closed_at is null)) with check (worker_id = auth.uid());
create policy packing_worker_delete on public.packing_operations for delete using (worker_id = auth.uid() and exists (select 1 from public.shifts s where s.id = shift_id and s.closed_at is null));
create policy work_entries_management_all on public.work_entries for all using (public.is_management()) with check (public.is_management());
create policy work_entries_worker_read on public.work_entries for select using (worker_id = auth.uid());
create policy work_entries_worker_insert on public.work_entries for insert with check (worker_id = auth.uid() and exists (select 1 from public.shifts s where s.id = shift_id and s.closed_at is null));
create policy work_entries_worker_update on public.work_entries for update using (worker_id = auth.uid() and exists (select 1 from public.shifts s where s.id = shift_id and s.closed_at is null)) with check (worker_id = auth.uid());
create policy work_entries_worker_delete on public.work_entries for delete using (worker_id = auth.uid() and exists (select 1 from public.shifts s where s.id = shift_id and s.closed_at is null));
create policy defects_management_all on public.defect_records for all using (public.is_management()) with check (public.is_management());
create policy defects_worker_read on public.defect_records for select using (worker_id = auth.uid());
create policy defects_worker_insert on public.defect_records for insert with check (worker_id = auth.uid() and exists (select 1 from public.shifts s where s.id = shift_id and s.closed_at is null));
create policy defects_worker_update on public.defect_records for update using (worker_id = auth.uid() and exists (select 1 from public.shifts s where s.id = shift_id and s.closed_at is null)) with check (worker_id = auth.uid());
create policy defects_worker_delete on public.defect_records for delete using (worker_id = auth.uid() and exists (select 1 from public.shifts s where s.id = shift_id and s.closed_at is null));
create policy shipments_management_all on public.shipments for all using (public.is_management()) with check (public.is_management());
create policy shipment_lines_management_all on public.shipment_lines for all using (public.is_management()) with check (public.is_management());
create policy ledger_management_read on public.inventory_ledger for select using (public.is_management());
create policy ledger_worker_read on public.inventory_ledger for select using (public.current_app_role() = 'worker');
create policy service_management_all on public.service_adjustments for all using (public.is_management()) with check (public.is_management());
create policy audit_management_read on public.audit_log for select using (public.is_management());

grant select on public.inventory_balances to authenticated;
grant execute on function public.confirm_shipment(uuid) to authenticated;
grant execute on function public.cancel_shipment(uuid) to authenticated;
grant execute on function public.confirm_receipt(uuid) to authenticated;
grant execute on function public.cancel_receipt(uuid) to authenticated;
grant execute on function public.close_batch(uuid, integer) to authenticated;
grant execute on function public.client_inventory_summary() to authenticated;
grant select on public.salary_entries to authenticated;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.current_client_id() to authenticated;
