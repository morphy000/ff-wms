import { z } from "zod";

const uuid = z.string().uuid("Некорректный идентификатор");
const positiveQuantity = z.coerce.number().int().positive("Количество должно быть больше нуля").max(10_000_000);
const nonBlank = z.string().trim().min(1, "Заполните обязательное поле").max(500);

export const packingSchema = z.object({
  batchId: uuid,
  listingId: uuid,
  scheme: z.enum(["fbo", "fbs"]),
  quantity: positiveQuantity,
  taskId: uuid.nullable().optional(),
  comment: z.string().trim().max(500).optional(),
});

export const defectSchema = z.object({
  batchId: uuid,
  sourceBucket: z.enum(["unpacked", "packed"]),
  quantity: positiveQuantity,
  reason: nonBlank,
});

export const workEntrySchema = z.object({
  activityTypeId: uuid,
  clientProductId: uuid.nullable(),
  batchId: uuid.nullable(),
  quantity: positiveQuantity,
  comment: z.string().trim().max(500).optional(),
});

export const workLogUpdateSchema = z.object({
  id: uuid,
  sourceType: z.enum(["packing", "defect", "work"]),
  quantity: positiveQuantity,
});

export const serviceAdjustmentSchema = z.object({
  batchId: uuid,
  bucket: z.enum(["unpacked", "packed", "defect"]),
  quantityDelta: z.coerce.number().int().min(-10_000_000).max(10_000_000).refine((value) => value !== 0, "Изменение не может быть нулевым"),
  reason: nonBlank,
});

export const taskSchema = z.object({
  workerId: uuid,
  clientProductId: uuid.nullable(),
  batchId: uuid.nullable(),
  listingId: uuid.nullable(),
  scheme: z.enum(["fbo", "fbs"]).nullable(),
  plannedQuantity: positiveQuantity.nullable(),
  dueOn: z.iso.date(),
  priority: z.coerce.number().int().min(1).max(3),
  comment: z.string().trim().max(1000).optional(),
});

export const receiptSchema = z.object({
  clientId: uuid,
  receivedOn: z.iso.date(),
  note: z.string().trim().max(1000).optional(),
  lines: z.array(z.object({
    clientProductId: uuid,
    batchCode: nonBlank.max(100),
    quantity: positiveQuantity,
  })).min(1, "Добавьте хотя бы одну позицию").max(100),
  attachments: z.array(z.object({
    path: z.string().trim().min(1).max(500),
    name: z.string().trim().min(1).max(255),
    type: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
    size: z.number().int().positive().max(10_485_760),
  })).max(10).default([]),
});

export const shipmentSchema = z.object({
  clientId: uuid,
  marketplace: z.enum(["wb", "ozon", "yandex_market"]),
  address: nonBlank,
  plannedOn: z.iso.date(),
  lines: z.array(z.object({
    batchId: uuid,
    listingId: uuid,
    scheme: z.enum(["fbo", "fbs"]),
    quantity: positiveQuantity,
  })).min(1, "Добавьте хотя бы одну позицию").max(200),
});

export const tariffSchema = z.object({
  activityTypeId: uuid,
  productId: uuid.nullable(),
  price: z.coerce.number().min(0, "Тариф не может быть отрицательным").max(1_000_000),
});

export const profileSchema = z.object({
  email: z.email("Введите корректный email"),
  password: z.string().min(8, "Пароль должен содержать минимум 8 символов").max(128),
  fullName: nonBlank.max(150),
  role: z.enum(["owner", "manager", "worker", "client"]),
  clientId: uuid.nullable(),
}).superRefine((value, context) => {
  if ((value.role === "client") !== Boolean(value.clientId)) {
    context.addIssue({ code: "custom", path: ["clientId"], message: "Для клиента нужно выбрать компанию" });
  }
});

export const clientSchema = z.object({ name: nonBlank.max(150) });
export const productSchema = z.object({ name: nonBlank.max(150) });
export const clientProductSchema = z.object({
  clientId: uuid,
  productId: uuid,
  displayName: z.string().trim().max(150).optional(),
});
export const listingSchema = z.object({
  clientProductId: uuid,
  marketplace: z.enum(["wb", "ozon", "yandex_market"]),
  article: nonBlank.max(150),
  label: z.string().trim().max(150).optional(),
});
