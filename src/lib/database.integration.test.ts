import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const migrationsDirectory = resolve(process.cwd(), "supabase/migrations");

const ids = {
  owner: "00000000-0000-0000-0000-000000000001",
  worker: "00000000-0000-0000-0000-000000000002",
  clientUser: "00000000-0000-0000-0000-000000000003",
  manager: "00000000-0000-0000-0000-000000000004",
  client: "10000000-0000-0000-0000-000000000001",
  product: "20000000-0000-0000-0000-000000000001",
  clientProduct: "30000000-0000-0000-0000-000000000001",
  listing: "40000000-0000-0000-0000-000000000001",
  receipt: "50000000-0000-0000-0000-000000000001",
  receiptLine: "60000000-0000-0000-0000-000000000001",
  shift: "70000000-0000-0000-0000-000000000001",
  packing: "80000000-0000-0000-0000-000000000001",
  shipment: "90000000-0000-0000-0000-000000000001",
  shipmentLine: "a0000000-0000-0000-0000-000000000001",
  task: "b0000000-0000-0000-0000-000000000001",
};

describe("Supabase schema", () => {
  let db: PGlite;

  beforeEach(async () => {
    db = new PGlite();
    await db.exec(`
      create role authenticated;
      create schema auth;
      create schema storage;
      create table auth.users (id uuid primary key);
      create table storage.buckets (
        id text primary key,
        name text not null,
        public boolean not null default false,
        file_size_limit bigint,
        allowed_mime_types text[]
      );
      create table storage.objects (
        id uuid primary key default gen_random_uuid(),
        bucket_id text not null references storage.buckets(id),
        name text not null,
        owner_id text
      );
      alter table storage.objects enable row level security;
      create or replace function auth.uid() returns uuid
      language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
    `);
    const migrationFiles = (await readdir(migrationsDirectory))
      .filter((name) => name.endsWith(".sql"))
      .sort();
    for (const name of migrationFiles) {
      const migration = (await readFile(resolve(migrationsDirectory, name), "utf8")).replace(
        "create extension if not exists pgcrypto;",
        "",
      );
      await db.exec(migration);
    }
  }, 20_000);

  afterEach(async () => {
    await db.close();
  });

  it("applies the complete initial migration", async () => {
    const result = await db.query<{ count: number }>(
      "select count(*)::int as count from pg_tables where schemaname = 'public'",
    );

    expect(result.rows[0].count).toBeGreaterThanOrEqual(19);
  });

  it("keeps receipt, packing, shipment and salary data consistent", async () => {
    await db.exec(`
      insert into auth.users(id) values ('${ids.owner}'), ('${ids.worker}'), ('${ids.clientUser}');
      insert into public.clients(id, name) values ('${ids.client}', 'Юля');
      insert into public.profiles(id, full_name, role) values
        ('${ids.owner}', 'Владелец', 'owner'),
        ('${ids.worker}', 'Работник', 'worker');
      insert into public.profiles(id, full_name, role, client_id) values
        ('${ids.clientUser}', 'Клиент', 'client', '${ids.client}');
      insert into public.product_catalog(id, name) values ('${ids.product}', 'Вакука 1');
      insert into public.client_products(id, client_id, product_id)
        values ('${ids.clientProduct}', '${ids.client}', '${ids.product}');
      insert into public.marketplace_listings(id, client_product_id, marketplace, article)
        values ('${ids.listing}', '${ids.clientProduct}', 'wb', 'WB-001');
      insert into public.tariffs(activity_type_id, product_id, price_per_unit, created_by)
        select id, '${ids.product}', 12, '${ids.owner}' from public.activity_types where code = 'packing';
      insert into public.receipts(id, client_id, created_by)
        values ('${ids.receipt}', '${ids.client}', '${ids.owner}');
      insert into public.receipt_lines(id, receipt_id, client_product_id, batch_code, quantity)
        values ('${ids.receiptLine}', '${ids.receipt}', '${ids.clientProduct}', 'Партия А', 100);
    `);
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.owner]);
    await db.query("select public.confirm_receipt($1)", [ids.receipt]);

    const batchResult = await db.query<{ id: string }>(
      "select id from public.batches where client_product_id = $1",
      [ids.clientProduct],
    );
    const batchId = batchResult.rows[0].id;
    await db.exec(`
      insert into public.shifts(id, worker_id) values ('${ids.shift}', '${ids.worker}');
      insert into public.work_tasks(
        id, worker_id, assigned_by, client_product_id, batch_id, listing_id,
        scheme, planned_quantity, due_on
      ) values (
        '${ids.task}', '${ids.worker}', '${ids.owner}', '${ids.clientProduct}', '${batchId}',
        '${ids.listing}', 'fbo', 40, current_date
      );
    `);
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.worker]);
    await db.query(
      `insert into public.packing_operations(
        id, shift_id, worker_id, batch_id, listing_id, scheme, quantity, rate_snapshot, task_id
      ) values ($1, $2, $3, $4, $5, 'fbo', 40, 0, $6)`,
      [ids.packing, ids.shift, ids.worker, batchId, ids.listing, ids.task],
    );

    const afterPacking = await db.query<{
      unpacked: bigint;
      packed: bigint;
      amount: string;
    }>(`
      select b.unpacked, b.packed, s.amount::text
      from public.inventory_balances b
      join public.salary_entries s on s.source_type = 'packing'
      where b.batch_id = '${batchId}' and s.id = '${ids.packing}'
    `);
    expect(Number(afterPacking.rows[0].unpacked)).toBe(60);
    expect(Number(afterPacking.rows[0].packed)).toBe(40);
    expect(Number(afterPacking.rows[0].amount)).toBe(480);
    const taskStatus = await db.query<{ status: string }>(
      "select status::text from public.work_tasks where id = $1",
      [ids.task],
    );
    expect(taskStatus.rows[0].status).toBe("done");

    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.owner]);
    await db.query(
      `insert into public.shipments(
        id, client_id, marketplace, warehouse_address, planned_on, created_by
      ) values ($1, $2, 'wb', 'Коледино', current_date, $3)`,
      [ids.shipment, ids.client, ids.owner],
    );
    await db.query(
      `insert into public.shipment_lines(
        id, shipment_id, batch_id, listing_id, scheme, quantity
      ) values ($1, $2, $3, $4, 'fbo', 30)`,
      [ids.shipmentLine, ids.shipment, batchId, ids.listing],
    );
    await db.query("select public.confirm_shipment($1)", [ids.shipment]);

    const shipped = await db.query<{ packed: bigint; shipped: bigint }>(
      "select packed, shipped from public.inventory_balances where batch_id = $1",
      [batchId],
    );
    expect(Number(shipped.rows[0].packed)).toBe(10);
    expect(Number(shipped.rows[0].shipped)).toBe(30);

    await expect(
      db.query("delete from public.shipment_lines where id = $1", [ids.shipmentLine]),
    ).rejects.toThrow("менять нельзя");

    await db.query("select public.cancel_shipment($1)", [ids.shipment]);
    const cancelled = await db.query<{ packed: bigint; shipped: bigint }>(
      "select packed, shipped from public.inventory_balances where batch_id = $1",
      [batchId],
    );
    expect(Number(cancelled.rows[0].packed)).toBe(40);
    expect(Number(cancelled.rows[0].shipped)).toBe(0);
  });

  it("preserves rate snapshots and prevents stock from going negative", async () => {
    await db.exec(`
      insert into auth.users(id) values ('${ids.owner}'), ('${ids.worker}');
      insert into public.clients(id, name) values ('${ids.client}', 'Клиент');
      insert into public.profiles(id, full_name, role) values
        ('${ids.owner}', 'Владелец', 'owner'), ('${ids.worker}', 'Работник', 'worker');
      insert into public.product_catalog(id, name) values ('${ids.product}', 'Товар');
      insert into public.client_products(id, client_id, product_id)
        values ('${ids.clientProduct}', '${ids.client}', '${ids.product}');
      insert into public.marketplace_listings(id, client_product_id, marketplace, article)
        values ('${ids.listing}', '${ids.clientProduct}', 'wb', 'A-1');
      insert into public.batches(id, client_product_id, code, expected_quantity)
        values ('${ids.receipt}', '${ids.clientProduct}', 'A', 12);
      insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id)
        values ('${ids.receipt}', 'outside', 'unpacked', 10, 'seed', '${ids.receiptLine}');
      insert into public.tariffs(activity_type_id, product_id, price_per_unit, created_by)
        select id, '${ids.product}', 12, '${ids.owner}' from public.activity_types where code = 'packing';
    `);
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.worker]);
    await db.query("insert into public.shifts(id, worker_id) values ($1, $2)", [ids.shift, ids.worker]);
    await db.query(
      `insert into public.packing_operations(
        id, shift_id, worker_id, batch_id, listing_id, scheme, quantity, rate_snapshot
      ) values ($1, $2, $3, $4, $5, 'fbs', 5, 0)`,
      [ids.packing, ids.shift, ids.worker, ids.receipt, ids.listing],
    );
    await db.exec(`
      update public.tariffs set effective_to = now() where effective_to is null;
      insert into public.tariffs(activity_type_id, product_id, price_per_unit, created_by)
        select id, '${ids.product}', 20, '${ids.owner}' from public.activity_types where code = 'packing';
    `);
    await db.query("update public.packing_operations set quantity = 6 where id = $1", [ids.packing]);

    const snapshot = await db.query<{ rate_snapshot: string }>(
      "select rate_snapshot::text from public.packing_operations where id = $1",
      [ids.packing],
    );
    expect(Number(snapshot.rows[0].rate_snapshot)).toBe(12);

    await expect(
      db.query(
        `insert into public.packing_operations(
          shift_id, worker_id, batch_id, listing_id, scheme, quantity, rate_snapshot
        ) values ($1, $2, $3, $4, 'fbs', 5, 0)`,
        [ids.shift, ids.worker, ids.receipt, ids.listing],
      ),
    ).rejects.toThrow("Недостаточно товара");

    await db.query(
      `insert into public.packing_operations(
        shift_id, worker_id, batch_id, listing_id, scheme, quantity, rate_snapshot
      ) values ($1, $2, $3, $4, 'fbs', 4, 0)`,
      [ids.shift, ids.worker, ids.receipt, ids.listing],
    );
    await db.query("select public.request_batch_reconciliation($1)", [ids.receipt]);
    const reconciliation = await db.query<{ status: string; confirmed_quantity: number; variance: number }>(
      "select status::text, confirmed_quantity, variance from public.batches where id = $1",
      [ids.receipt],
    );
    expect(reconciliation.rows[0]).toMatchObject({
      status: "reconciling", confirmed_quantity: 10, variance: -2,
    });
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.owner]);
    await db.query("select public.close_batch($1, $2)", [ids.receipt, 10]);
    const closed = await db.query<{ status: string }>(
      "select status::text from public.batches where id = $1",
      [ids.receipt],
    );
    expect(closed.rows[0].status).toBe("closed");
  });

  it("enforces manager role boundaries and client inventory isolation", async () => {
    const otherClient = "10000000-0000-0000-0000-000000000002";
    const otherProduct = "20000000-0000-0000-0000-000000000002";
    const otherClientProduct = "30000000-0000-0000-0000-000000000002";
    const otherBatch = "50000000-0000-0000-0000-000000000002";
    await db.exec(`
      grant usage on schema public to authenticated;
      grant select, insert, update, delete on all tables in schema public to authenticated;
      grant usage, select on all sequences in schema public to authenticated;
      insert into auth.users(id) values
        ('${ids.owner}'), ('${ids.manager}'), ('${ids.worker}'), ('${ids.clientUser}');
      insert into public.clients(id, name) values
        ('${ids.client}', 'Клиент 1'), ('${otherClient}', 'Клиент 2');
      insert into public.profiles(id, full_name, role) values
        ('${ids.owner}', 'Владелец', 'owner'),
        ('${ids.manager}', 'Руководитель', 'manager'),
        ('${ids.worker}', 'Работник', 'worker');
      insert into public.profiles(id, full_name, role, client_id) values
        ('${ids.clientUser}', 'Клиентский вход', 'client', '${ids.client}');
      insert into public.product_catalog(id, name) values
        ('${ids.product}', 'Товар 1'), ('${otherProduct}', 'Товар 2');
      insert into public.client_products(id, client_id, product_id) values
        ('${ids.clientProduct}', '${ids.client}', '${ids.product}'),
        ('${otherClientProduct}', '${otherClient}', '${otherProduct}');
      insert into public.batches(id, client_product_id, code) values
        ('${ids.receipt}', '${ids.clientProduct}', 'A'),
        ('${otherBatch}', '${otherClientProduct}', 'B');
      insert into public.inventory_ledger(batch_id, from_bucket, to_bucket, quantity, source_type, source_id) values
        ('${ids.receipt}', 'outside', 'unpacked', 25, 'seed', '${ids.receiptLine}'),
        ('${otherBatch}', 'outside', 'unpacked', 99, 'seed', '${ids.shipmentLine}');
      insert into public.tariffs(activity_type_id, product_id, price_per_unit, created_by)
        select id, '${ids.product}', 12, '${ids.owner}'
        from public.activity_types where code = 'packing';
    `);

    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.manager]);
    await db.exec("set role authenticated");
    await db.query(
      "update public.profiles set full_name = 'Изменённый владелец' where id = $1",
      [ids.owner],
    ).catch(() => undefined);
    await expect(
      db.query("update public.profiles set role = 'manager' where id = $1", [ids.worker]),
    ).rejects.toThrow("row-level security");
    await db.query("update public.profiles set full_name = 'Новый сотрудник' where id = $1", [ids.worker]);
    await db.exec("reset role");

    const profiles = await db.query<{ id: string; full_name: string; role: string }>(
      "select id, full_name, role::text from public.profiles where id in ($1, $2) order by id",
      [ids.owner, ids.worker],
    );
    expect(profiles.rows.find((row) => row.id === ids.owner)?.full_name).toBe("Владелец");
    expect(profiles.rows.find((row) => row.id === ids.worker)?.full_name).toBe("Новый сотрудник");
    expect(profiles.rows.find((row) => row.id === ids.worker)?.role).toBe("worker");

    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.clientUser]);
    await db.exec("set role authenticated");
    const clientSummary = await db.query<{ product_name: string; physical_on_site: bigint }>(
      "select product_name, physical_on_site from public.client_inventory_summary()",
    );
    const clientCatalog = await db.query<{ count: number }>(
      "select count(*)::int as count from public.product_catalog",
    );
    const clientTariffs = await db.query<{ count: number }>(
      "select count(*)::int as count from public.tariffs",
    );
    await db.exec("reset role");
    expect(clientSummary.rows).toHaveLength(1);
    expect(clientSummary.rows[0].product_name).toBe("Товар 1");
    expect(Number(clientSummary.rows[0].physical_on_site)).toBe(25);
    expect(clientCatalog.rows[0].count).toBe(1);
    expect(clientTariffs.rows[0].count).toBe(0);

    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids.worker]);
    await db.exec("set role authenticated");
    await db.query("insert into public.shifts(id, worker_id) values ($1, $2)", [ids.shift, ids.worker]);
    await db.query("update public.shifts set closed_at = now() where id = $1", [ids.shift]);
    await db.query("update public.shifts set closed_at = null where id = $1", [ids.shift]).catch(() => undefined);
    const workerClients = await db.query<{ count: number }>(
      "select count(*)::int as count from public.clients",
    );
    await db.exec("reset role");
    const closedShift = await db.query<{ closed: boolean }>(
      "select (closed_at is not null) as closed from public.shifts where id = $1",
      [ids.shift],
    );
    expect(workerClients.rows[0].count).toBe(2);
    expect(closedShift.rows[0].closed).toBe(true);
  });
});
