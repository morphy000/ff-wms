import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  ActivityTypeDTO,
  AppRole,
  AuditDTO,
  ClientDTO,
  ClientProductDTO,
  DashboardData,
  InventoryDTO,
  ListingDTO,
  ProductDTO,
  ProfileDTO,
  ReceiptDTO,
  ServiceAdjustmentDTO,
  ShiftDTO,
  ShipmentDTO,
  TariffDTO,
  TaskDTO,
  WorkLogDTO,
} from "@/types/app";

type Row = Record<string, unknown>;

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value as Row[] : [];
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function number(value: unknown): number {
  return typeof value === "number" ? value : Number(value ?? 0);
}

function boolean(value: unknown): boolean {
  return value !== false;
}

function resultData(result: { data: unknown; error: { message: string } | null }, label: string): Row[] {
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return rows(result.data);
}

export async function loadDashboardData(): Promise<DashboardData> {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) redirect("/login");

  const profileResult = await supabase
    .from("profiles")
    .select("id, full_name, role, client_id, is_active")
    .eq("id", authData.user.id)
    .single();
  if (profileResult.error || !profileResult.data) {
    throw new Error("Для этого аккаунта не создан профиль WMS");
  }

  const profileRow = profileResult.data as unknown as Row;
  const profile: ProfileDTO = {
    id: text(profileRow.id),
    name: text(profileRow.full_name, authData.user.email ?? "Пользователь"),
    role: text(profileRow.role) as AppRole,
    clientId: nullableText(profileRow.client_id),
    active: boolean(profileRow.is_active),
  };
  if (!profile.active) throw new Error("Профиль отключён. Обратитесь к руководителю склада");

  if (profile.role === "client") return loadClientDashboard(supabase, profile);

  const [
    clientsResult,
    productsResult,
    clientProductsResult,
    listingsResult,
    batchesResult,
    balancesResult,
    profilesResult,
    shiftsResult,
    activitiesResult,
    tariffsResult,
    packingResult,
    defectsResult,
    workEntriesResult,
    tasksResult,
    receiptsResult,
    receiptLinesResult,
    shipmentsResult,
    shipmentLinesResult,
    serviceResult,
    auditResult,
  ] = await Promise.all([
    supabase.from("clients").select("id, name, is_active").order("name"),
    supabase.from("product_catalog").select("id, name, is_active").order("name"),
    supabase.from("client_products").select("id, client_id, product_id, display_name, is_active"),
    supabase.from("marketplace_listings").select("id, client_product_id, marketplace, article, label, is_active"),
    supabase.from("batches").select("id, client_product_id, code, received_on, status, expected_quantity, confirmed_quantity, variance").order("received_on"),
    supabase.from("inventory_balances").select("batch_id, client_product_id, unpacked, packed, defect, shipped, physical_on_site"),
    supabase.from("profiles").select("id, full_name, role, client_id, is_active").order("full_name"),
    supabase.from("shifts").select("id, worker_id, opened_at, closed_at, forced_closed_by").order("opened_at", { ascending: false }).limit(100),
    supabase.from("activity_types").select("id, code, name, is_active").order("name"),
    supabase.from("tariffs").select("id, activity_type_id, product_id, price_per_unit, effective_from").is("effective_to", null).order("effective_from", { ascending: false }),
    supabase.from("packing_operations").select("id, worker_id, batch_id, listing_id, scheme, quantity, rate_snapshot, task_id, created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("defect_records").select("id, worker_id, batch_id, quantity, rate_snapshot, created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("work_entries").select("id, worker_id, activity_type_id, client_product_id, batch_id, quantity, rate_snapshot, created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("work_tasks").select("id, worker_id, client_product_id, batch_id, listing_id, scheme, planned_quantity, due_on, priority, status, comment, created_at").order("due_on").limit(200),
    supabase.from("receipts").select("id, client_id, status, received_on, note, attachments, created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("receipt_lines").select("id, receipt_id, quantity"),
    supabase.from("shipments").select("id, client_id, marketplace, status, warehouse_address, planned_on, shipped_at, created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("shipment_lines").select("id, shipment_id, quantity"),
    supabase.from("service_adjustments").select("id, batch_id, bucket, quantity_delta, reason, created_by, created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("audit_log").select("id, table_name, record_id, action, actor_id, created_at").order("created_at", { ascending: false }).limit(100),
  ]);

  const clientsRows = resultData(clientsResult, "Клиенты");
  const productsRows = resultData(productsResult, "Товары");
  const clientProductRows = resultData(clientProductsResult, "Товары клиентов");
  const listingRows = resultData(listingsResult, "Карточки маркетплейсов");
  const batchRows = resultData(batchesResult, "Партии");
  const balanceRows = resultData(balancesResult, "Остатки");
  const profileRows = resultData(profilesResult, "Профили");
  const activityRows = resultData(activitiesResult, "Действия");

  const clients: ClientDTO[] = clientsRows.map((row) => ({
    id: text(row.id), name: text(row.name), active: boolean(row.is_active),
  }));
  const products: ProductDTO[] = productsRows.map((row) => ({
    id: text(row.id), name: text(row.name), active: boolean(row.is_active),
  }));
  const profiles: ProfileDTO[] = profileRows.map((row) => ({
    id: text(row.id), name: text(row.full_name), role: text(row.role) as AppRole,
    clientId: nullableText(row.client_id), active: boolean(row.is_active),
  }));
  const activities: ActivityTypeDTO[] = activityRows.map((row) => ({
    id: text(row.id), code: text(row.code), name: text(row.name), active: boolean(row.is_active),
  }));

  const clientById = new Map(clients.map((item) => [item.id, item]));
  const productById = new Map(products.map((item) => [item.id, item]));
  const profileById = new Map(profiles.map((item) => [item.id, item]));
  profileById.set(profile.id, profile);
  const activityById = new Map(activities.map((item) => [item.id, item]));

  const clientProducts: ClientProductDTO[] = clientProductRows.map((row) => {
    const clientId = text(row.client_id);
    const productId = text(row.product_id);
    const productName = productById.get(productId)?.name ?? "Товар";
    return {
      id: text(row.id), clientId, productId,
      clientName: clientById.get(clientId)?.name ?? "Клиент",
      productName,
      displayName: text(row.display_name, productName),
      active: boolean(row.is_active),
    };
  });
  const clientProductById = new Map(clientProducts.map((item) => [item.id, item]));

  const listings: ListingDTO[] = listingRows.map((row) => ({
    id: text(row.id), clientProductId: text(row.client_product_id),
    marketplace: text(row.marketplace) as ListingDTO["marketplace"],
    article: text(row.article), label: nullableText(row.label), active: boolean(row.is_active),
  }));
  const listingById = new Map(listings.map((item) => [item.id, item]));
  const balanceByBatch = new Map(balanceRows.map((row) => [text(row.batch_id), row]));

  const inventory: InventoryDTO[] = batchRows.map((row) => {
    const batchId = text(row.id);
    const clientProduct = clientProductById.get(text(row.client_product_id));
    const balance = balanceByBatch.get(batchId) ?? {};
    return {
      batchId,
      clientProductId: clientProduct?.id ?? text(row.client_product_id),
      clientId: clientProduct?.clientId ?? "",
      productId: clientProduct?.productId ?? "",
      clientName: clientProduct?.clientName ?? "Клиент",
      productName: clientProduct?.displayName ?? "Товар",
      batchCode: text(row.code),
      receivedOn: text(row.received_on),
      status: text(row.status, "open") as InventoryDTO["status"],
      expectedQuantity: row.expected_quantity === null ? null : number(row.expected_quantity),
      confirmedQuantity: row.confirmed_quantity === null ? null : number(row.confirmed_quantity),
      variance: row.variance === null ? null : number(row.variance),
      unpacked: number(balance.unpacked), packed: number(balance.packed),
      defect: number(balance.defect), shipped: number(balance.shipped),
      physical: number(balance.physical_on_site),
    };
  });
  const batchById = new Map(inventory.map((item) => [item.batchId, item]));

  const shifts: ShiftDTO[] = resultData(shiftsResult, "Смены").map((row) => ({
    id: text(row.id), workerId: text(row.worker_id), openedAt: text(row.opened_at),
    closedAt: nullableText(row.closed_at), forcedClosedBy: nullableText(row.forced_closed_by),
  }));
  const tariffs: TariffDTO[] = resultData(tariffsResult, "Тарифы").map((row) => ({
    id: text(row.id), activityTypeId: text(row.activity_type_id),
    activityName: activityById.get(text(row.activity_type_id))?.name ?? "Действие",
    productId: nullableText(row.product_id),
    productName: nullableText(row.product_id) ? productById.get(text(row.product_id))?.name ?? "Товар" : "Любой товар",
    price: number(row.price_per_unit), effectiveFrom: text(row.effective_from),
  }));

  const packingRows = resultData(packingResult, "Упаковка");
  const defectRows = resultData(defectsResult, "Брак");
  const workEntryRows = resultData(workEntriesResult, "Рабочие операции");
  const workLogs: WorkLogDTO[] = [
    ...packingRows.map((row): WorkLogDTO => {
      const batch = batchById.get(text(row.batch_id));
      const listing = listingById.get(text(row.listing_id));
      return {
        id: text(row.id), sourceType: "packing", workerId: text(row.worker_id),
        workerName: profileById.get(text(row.worker_id))?.name ?? profile.name,
        action: "Упаковка", productName: batch?.productName ?? "Товар",
        quantity: number(row.quantity), rate: number(row.rate_snapshot),
        amount: number(row.quantity) * number(row.rate_snapshot),
        marketplace: listing?.marketplace ?? null,
        scheme: nullableText(row.scheme) as WorkLogDTO["scheme"], createdAt: text(row.created_at),
      };
    }),
    ...defectRows.map((row): WorkLogDTO => {
      const batch = batchById.get(text(row.batch_id));
      return {
        id: text(row.id), sourceType: "defect", workerId: text(row.worker_id),
        workerName: profileById.get(text(row.worker_id))?.name ?? profile.name,
        action: "Брак", productName: batch?.productName ?? "Товар",
        quantity: number(row.quantity), rate: number(row.rate_snapshot),
        amount: number(row.quantity) * number(row.rate_snapshot),
        marketplace: null, scheme: null, createdAt: text(row.created_at),
      };
    }),
    ...workEntryRows.map((row): WorkLogDTO => {
      const clientProduct = clientProductById.get(text(row.client_product_id));
      return {
        id: text(row.id), sourceType: "work", workerId: text(row.worker_id),
        workerName: profileById.get(text(row.worker_id))?.name ?? profile.name,
        action: activityById.get(text(row.activity_type_id))?.name ?? "Работа",
        productName: clientProduct?.displayName ?? "Без товара",
        quantity: number(row.quantity), rate: number(row.rate_snapshot),
        amount: number(row.quantity) * number(row.rate_snapshot),
        marketplace: null, scheme: null, createdAt: text(row.created_at),
      };
    }),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const completedByTask = new Map<string, number>();
  for (const row of packingRows) {
    const taskId = nullableText(row.task_id);
    if (taskId) completedByTask.set(taskId, (completedByTask.get(taskId) ?? 0) + number(row.quantity));
  }
  const tasks: TaskDTO[] = resultData(tasksResult, "Задания").map((row) => ({
    id: text(row.id), workerId: text(row.worker_id),
    workerName: profileById.get(text(row.worker_id))?.name ?? "Работник",
    clientProductId: nullableText(row.client_product_id),
    productName: clientProductById.get(text(row.client_product_id))?.displayName ?? "Любая работа",
    batchId: nullableText(row.batch_id), listingId: nullableText(row.listing_id),
    scheme: nullableText(row.scheme) as TaskDTO["scheme"],
    plannedQuantity: row.planned_quantity === null ? null : number(row.planned_quantity),
    completedQuantity: completedByTask.get(text(row.id)) ?? 0,
    dueOn: text(row.due_on), priority: number(row.priority),
    status: text(row.status) as TaskDTO["status"], comment: nullableText(row.comment),
  }));

  const receiptLines = resultData(receiptLinesResult, "Позиции приёмки");
  const receiptTotals = aggregateLines(receiptLines, "receipt_id");
  const receiptRows = resultData(receiptsResult, "Приёмки");
  const attachmentPaths = receiptRows.flatMap((row) => rows(row.attachments).map((attachment) => text(attachment.path)).filter(Boolean));
  const signedUrlByPath = new Map<string, string>();
  if (attachmentPaths.length > 0) {
    const signed = await supabase.storage.from("receipt-attachments").createSignedUrls(attachmentPaths, 3600);
    if (signed.error) throw new Error(`Вложения приёмки: ${signed.error.message}`);
    for (const item of rows(signed.data)) {
      signedUrlByPath.set(text(item.path), text(item.signedUrl));
    }
  }
  const receipts: ReceiptDTO[] = receiptRows.map((row) => {
    const totals = receiptTotals.get(text(row.id)) ?? { count: 0, quantity: 0 };
    return {
      id: text(row.id), clientId: text(row.client_id),
      clientName: clientById.get(text(row.client_id))?.name ?? "Клиент",
      status: text(row.status) as ReceiptDTO["status"], receivedOn: text(row.received_on),
      quantity: totals.quantity, lineCount: totals.count, note: nullableText(row.note),
      attachments: rows(row.attachments).map((attachment) => ({
        name: text(attachment.name, "Вложение"),
        url: signedUrlByPath.get(text(attachment.path)) ?? "",
      })).filter((attachment) => Boolean(attachment.url)),
      createdAt: text(row.created_at),
    };
  });

  const shipmentLines = resultData(shipmentLinesResult, "Позиции отгрузки");
  const shipmentTotals = aggregateLines(shipmentLines, "shipment_id");
  const shipments: ShipmentDTO[] = resultData(shipmentsResult, "Отгрузки").map((row) => {
    const totals = shipmentTotals.get(text(row.id)) ?? { count: 0, quantity: 0 };
    return {
      id: text(row.id), clientId: text(row.client_id),
      clientName: clientById.get(text(row.client_id))?.name ?? "Клиент",
      marketplace: text(row.marketplace) as ShipmentDTO["marketplace"],
      status: text(row.status) as ShipmentDTO["status"], address: text(row.warehouse_address),
      plannedOn: text(row.planned_on), shippedAt: nullableText(row.shipped_at),
      quantity: totals.quantity, lineCount: totals.count, createdAt: text(row.created_at),
    };
  });

  const serviceAdjustments: ServiceAdjustmentDTO[] = resultData(serviceResult, "Сервисные операции").map((row) => ({
    id: text(row.id), batchId: text(row.batch_id),
    bucket: text(row.bucket) as ServiceAdjustmentDTO["bucket"],
    delta: number(row.quantity_delta), reason: text(row.reason),
    createdBy: text(row.created_by), createdAt: text(row.created_at),
  }));
  const audit: AuditDTO[] = resultData(auditResult, "Журнал").map((row) => ({
    id: number(row.id), tableName: text(row.table_name), recordId: text(row.record_id),
    action: text(row.action) as AuditDTO["action"], actorId: nullableText(row.actor_id),
    actorName: profileById.get(text(row.actor_id))?.name ?? "Система", createdAt: text(row.created_at),
  }));

  return {
    mode: "live", profile, clients, products, clientProducts, listings, inventory,
    profiles, shifts, activities, tariffs, workLogs, tasks, receipts, shipments,
    serviceAdjustments, audit,
  };
}

async function loadClientDashboard(
  supabase: Awaited<ReturnType<typeof createClient>>,
  profile: ProfileDTO,
): Promise<DashboardData> {
  const summaryResult = await supabase.rpc("client_inventory_summary");
  if (summaryResult.error) throw new Error(`Остатки клиента: ${summaryResult.error.message}`);
  const summary = rows(summaryResult.data);
  const inventory: InventoryDTO[] = summary.map((row) => ({
    batchId: text(row.client_product_id), clientProductId: text(row.client_product_id),
    clientId: profile.clientId ?? "", productId: "", clientName: profile.name,
    productName: text(row.product_name), batchCode: "Все партии", receivedOn: "",
    status: "open", unpacked: number(row.unpacked), packed: number(row.packed),
    expectedQuantity: null, confirmedQuantity: null, variance: null,
    defect: number(row.defect), shipped: 0, physical: number(row.physical_on_site),
  }));
  return {
    mode: "live", profile, inventory, profiles: [profile], clients: [], products: [],
    clientProducts: [], listings: [], shifts: [], activities: [], tariffs: [], workLogs: [],
    tasks: [], receipts: [], shipments: [], serviceAdjustments: [], audit: [],
  };
}

function aggregateLines(lineRows: Row[], parentKey: string) {
  const totals = new Map<string, { count: number; quantity: number }>();
  for (const row of lineRows) {
    const parentId = text(row[parentKey]);
    const current = totals.get(parentId) ?? { count: 0, quantity: 0 };
    current.count += 1;
    current.quantity += number(row.quantity);
    totals.set(parentId, current);
  }
  return totals;
}
