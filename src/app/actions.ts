"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  clientProductSchema,
  clientSchema,
  defectSchema,
  listingSchema,
  packingSchema,
  productSchema,
  profileSchema,
  receiptSchema,
  serviceAdjustmentSchema,
  shipmentSchema,
  tariffSchema,
  taskSchema,
  workLogUpdateSchema,
  workEntrySchema,
} from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, AppRole } from "@/types/app";

const idSchema = z.string().uuid("Некорректный идентификатор");

type ServerClient = Awaited<ReturnType<typeof createClient>>;

interface Context {
  supabase: ServerClient;
  userId: string;
  role: AppRole;
}

async function getContext(allowed: AppRole[]): Promise<Context> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error("Демонстрационный режим: сначала подключите Supabase");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Сессия истекла. Войдите снова");
  const profile = await supabase.from("profiles").select("role, is_active").eq("id", data.user.id).single();
  if (profile.error || !profile.data) throw new Error("Профиль WMS не найден");
  const row = profile.data as unknown as { role: AppRole; is_active: boolean };
  if (!row.is_active) throw new Error("Профиль отключён");
  if (!allowed.includes(row.role)) throw new Error("Недостаточно прав для этого действия");
  return { supabase, userId: data.user.id, role: row.role };
}

async function activeShift(context: Context): Promise<string> {
  const result = await context.supabase
    .from("shifts")
    .select("id")
    .eq("worker_id", context.userId)
    .is("closed_at", null)
    .maybeSingle();
  if (result.error) throw result.error;
  const row = result.data as unknown as { id: string } | null;
  if (!row) throw new Error("Сначала откройте рабочую смену");
  return row.id;
}

function messageFrom(error: unknown): string {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Проверьте заполнение формы";
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error && "message" in error) return String(error.message);
  return "Операцию не удалось выполнить";
}

async function action(run: () => Promise<string>): Promise<ActionResult> {
  try {
    const message = await run();
    revalidatePath("/");
    return { ok: true, message };
  } catch (error) {
    return { ok: false, message: messageFrom(error) };
  }
}

export async function openShift(): Promise<ActionResult> {
  return action(async () => {
    const context = await getContext(["owner", "manager", "worker"]);
    const existing = await context.supabase.from("shifts").select("id").eq("worker_id", context.userId).is("closed_at", null).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) throw new Error("У вас уже есть открытая смена");
    const result = await context.supabase.from("shifts").insert({ worker_id: context.userId });
    if (result.error) throw result.error;
    return "Смена открыта";
  });
}

export async function closeShift(): Promise<ActionResult> {
  return action(async () => {
    const context = await getContext(["owner", "manager", "worker"]);
    const shiftId = await activeShift(context);
    const result = await context.supabase.from("shifts").update({ closed_at: new Date().toISOString() }).eq("id", shiftId).is("closed_at", null);
    if (result.error) throw result.error;
    return "Смена закрыта; записи за неё зафиксированы";
  });
}

export async function forceCloseShift(shiftIdInput: string): Promise<ActionResult> {
  return action(async () => {
    const shiftId = idSchema.parse(shiftIdInput);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.from("shifts").update({
      closed_at: new Date().toISOString(), forced_closed_by: context.userId,
    }).eq("id", shiftId).is("closed_at", null);
    if (result.error) throw result.error;
    return "Смена принудительно закрыта";
  });
}

export async function requestBatchReconciliation(batchIdInput: string): Promise<ActionResult> {
  return action(async () => {
    const batchId = idSchema.parse(batchIdInput);
    const context = await getContext(["owner", "manager", "worker"]);
    const result = await context.supabase.rpc("request_batch_reconciliation", { p_batch_id: batchId });
    if (result.error) throw result.error;
    return "Партия передана руководителю на сверку";
  });
}

export async function confirmBatchClose(batchIdInput: string, confirmedQuantityInput: number): Promise<ActionResult> {
  return action(async () => {
    const batchId = idSchema.parse(batchIdInput);
    const confirmedQuantity = z.number().int().min(0).parse(confirmedQuantityInput);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.rpc("close_batch", {
      p_batch_id: batchId, p_confirmed_quantity: confirmedQuantity,
    });
    if (result.error) throw result.error;
    return "Партия закрыта; расхождение зафиксировано";
  });
}

export async function createPacking(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = packingSchema.parse(input);
    const context = await getContext(["owner", "manager", "worker"]);
    const shiftId = await activeShift(context);
    const result = await context.supabase.from("packing_operations").insert({
      shift_id: shiftId,
      worker_id: context.userId,
      batch_id: values.batchId,
      listing_id: values.listingId,
      scheme: values.scheme,
      quantity: values.quantity,
      rate_snapshot: 0,
      task_id: values.taskId ?? null,
      comment: values.comment || null,
    });
    if (result.error) throw result.error;
    return `Упаковка ${values.quantity} шт. записана`;
  });
}

export async function createDefect(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = defectSchema.parse(input);
    const context = await getContext(["owner", "manager", "worker"]);
    const shiftId = await activeShift(context);
    const result = await context.supabase.from("defect_records").insert({
      shift_id: shiftId, worker_id: context.userId, batch_id: values.batchId,
      source_bucket: values.sourceBucket, quantity: values.quantity,
      reason: values.reason, rate_snapshot: 0,
    });
    if (result.error) throw result.error;
    return `Брак ${values.quantity} шт. зафиксирован`;
  });
}

export async function createWorkEntry(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = workEntrySchema.parse(input);
    const context = await getContext(["owner", "manager", "worker"]);
    const shiftId = await activeShift(context);
    const result = await context.supabase.from("work_entries").insert({
      shift_id: shiftId, worker_id: context.userId,
      activity_type_id: values.activityTypeId,
      client_product_id: values.clientProductId,
      batch_id: values.batchId,
      quantity: values.quantity, rate_snapshot: 0,
      comment: values.comment || null,
    });
    if (result.error) throw result.error;
    return `Работа ${values.quantity} шт. записана`;
  });
}

export async function updateOwnWorkLog(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = workLogUpdateSchema.parse(input);
    const context = await getContext(["owner", "manager", "worker"]);
    const table = values.sourceType === "packing"
      ? "packing_operations"
      : values.sourceType === "defect"
        ? "defect_records"
        : "work_entries";
    const result = await context.supabase
      .from(table)
      .update({ quantity: values.quantity })
      .eq("id", values.id)
      .eq("worker_id", context.userId)
      .select("id")
      .maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new Error("Запись не найдена или смена уже закрыта");
    return "Количество исправлено; предыдущее значение сохранено в истории";
  });
}

export async function createServiceAdjustment(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = serviceAdjustmentSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.from("service_adjustments").insert({
      batch_id: values.batchId, bucket: values.bucket,
      quantity_delta: values.quantityDelta, reason: values.reason, created_by: context.userId,
    });
    if (result.error) throw result.error;
    return "Остаток скорректирован; запись сохранена в техническом журнале";
  });
}

export async function createTask(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = taskSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.from("work_tasks").insert({
      worker_id: values.workerId, assigned_by: context.userId,
      client_product_id: values.clientProductId, batch_id: values.batchId,
      listing_id: values.listingId, scheme: values.scheme,
      planned_quantity: values.plannedQuantity, due_on: values.dueOn,
      priority: values.priority, comment: values.comment || null,
    });
    if (result.error) throw result.error;
    return "Задание назначено работнику";
  });
}

export async function createReceipt(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = receiptSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    const header = await context.supabase.from("receipts").insert({
      client_id: values.clientId, received_on: values.receivedOn,
      note: values.note || null, attachments: values.attachments, created_by: context.userId,
    }).select("id").single();
    if (header.error || !header.data) throw header.error ?? new Error("Не удалось создать приёмку");
    const receiptId = (header.data as unknown as { id: string }).id;
    const lines = await context.supabase.from("receipt_lines").insert(values.lines.map((line) => ({
      receipt_id: receiptId, client_product_id: line.clientProductId,
      batch_code: line.batchCode, quantity: line.quantity,
    })));
    if (lines.error) {
      await context.supabase.from("receipts").delete().eq("id", receiptId).eq("status", "draft");
      throw lines.error;
    }
    return "Черновик приёмки создан";
  });
}

export async function confirmReceipt(idInput: string): Promise<ActionResult> {
  return documentRpc(idInput, "confirm_receipt", "Приёмка подтверждена; товар добавлен в остатки");
}

export async function cancelReceipt(idInput: string): Promise<ActionResult> {
  return documentRpc(idInput, "cancel_receipt", "Приёмка отменена; выполнена обратная корректировка");
}

export async function createShipment(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = shipmentSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    const header = await context.supabase.from("shipments").insert({
      client_id: values.clientId, marketplace: values.marketplace,
      warehouse_address: values.address, planned_on: values.plannedOn,
      created_by: context.userId,
    }).select("id").single();
    if (header.error || !header.data) throw header.error ?? new Error("Не удалось создать отгрузку");
    const shipmentId = (header.data as unknown as { id: string }).id;
    const lines = await context.supabase.from("shipment_lines").insert(values.lines.map((line) => ({
      shipment_id: shipmentId, batch_id: line.batchId, listing_id: line.listingId,
      scheme: line.scheme, quantity: line.quantity,
    })));
    if (lines.error) {
      await context.supabase.from("shipments").delete().eq("id", shipmentId).eq("status", "draft");
      throw lines.error;
    }
    return "Черновик отгрузки создан";
  });
}

export async function confirmShipment(idInput: string): Promise<ActionResult> {
  return documentRpc(idInput, "confirm_shipment", "Отгрузка подтверждена; товар списан со склада");
}

export async function cancelShipment(idInput: string): Promise<ActionResult> {
  return documentRpc(idInput, "cancel_shipment", "Отгрузка отменена; товар возвращён в упакованный остаток");
}

async function documentRpc(idInput: string, rpc: string, success: string): Promise<ActionResult> {
  return action(async () => {
    const id = idSchema.parse(idInput);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.rpc(rpc, { [rpc.includes("shipment") ? "p_shipment_id" : "p_receipt_id"]: id });
    if (result.error) throw result.error;
    return success;
  });
}

export async function replaceTariff(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = tariffSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.rpc("replace_tariff", {
      p_activity_type_id: values.activityTypeId,
      p_product_id: values.productId,
      p_price: values.price,
    });
    if (result.error) throw result.error;
    return "Новый тариф сохранён; старые операции не пересчитаны";
  });
}

export async function createClientRecord(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = clientSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.from("clients").insert({ name: values.name });
    if (result.error) throw result.error;
    return "Клиент добавлен";
  });
}

export async function createProductRecord(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = productSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.from("product_catalog").insert({ name: values.name });
    if (result.error) throw result.error;
    return "Физический товар добавлен";
  });
}

export async function linkClientProduct(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = clientProductSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.from("client_products").insert({
      client_id: values.clientId, product_id: values.productId,
      display_name: values.displayName || null,
    });
    if (result.error) throw result.error;
    return "Товар привязан к клиенту";
  });
}

export async function createListing(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = listingSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    const result = await context.supabase.from("marketplace_listings").insert({
      client_product_id: values.clientProductId, marketplace: values.marketplace,
      article: values.article, label: values.label || null,
    });
    if (result.error) throw result.error;
    return "Карточка маркетплейса добавлена";
  });
}

export async function createUserProfile(input: unknown): Promise<ActionResult> {
  return action(async () => {
    const values = profileSchema.parse(input);
    const context = await getContext(["owner", "manager"]);
    if (context.role === "manager" && !["worker", "client"].includes(values.role)) {
      throw new Error("Руководитель может создавать только работников и клиентов");
    }
    const admin = createAdminClient();
    const created = await admin.auth.admin.createUser({
      email: values.email, password: values.password, email_confirm: true,
      user_metadata: { full_name: values.fullName },
    });
    if (created.error || !created.data.user) throw created.error ?? new Error("Не удалось создать аккаунт");
    const profileInsert = await admin.from("profiles").insert({
      id: created.data.user.id, full_name: values.fullName, role: values.role,
      client_id: values.clientId,
    });
    if (profileInsert.error) {
      await admin.auth.admin.deleteUser(created.data.user.id);
      throw profileInsert.error;
    }
    return "Аккаунт и профиль WMS созданы";
  });
}

export async function signOut(): Promise<ActionResult> {
  return action(async () => {
    const supabase = await createClient();
    const result = await supabase.auth.signOut();
    if (result.error) throw result.error;
    return "Вы вышли из системы";
  });
}
