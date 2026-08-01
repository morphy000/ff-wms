import { employees, inventoryRows, recentEntries, tariffs, tasks } from "@/lib/demo-data";
import type { DashboardData } from "@/types/app";

export function getDemoDashboard(): DashboardData {
  const profile = {
    id: "demo-owner",
    name: "Дмитрий Бордос",
    role: "owner" as const,
    clientId: null,
    active: true,
  };
  return {
    mode: "demo",
    profile,
    clients: [
      { id: "client-yulia", name: "Юля", active: true },
      { id: "client-juzza", name: "JUZZA", active: true },
      { id: "client-artem", name: "Артём", active: true },
    ],
    products: [
      { id: "product-vakuka", name: "Вакука 1", active: true },
      { id: "product-cup", name: "Термокружка", active: true },
      { id: "product-shirt", name: "Футболка Basic", active: true },
    ],
    clientProducts: inventoryRows.map((row) => ({
      id: `cp-${row.id}`, clientId: `client-${row.client.toLowerCase()}`,
      productId: `product-${row.product.toLowerCase()}`, clientName: row.client,
      productName: row.product, displayName: row.product, active: true,
    })),
    listings: inventoryRows.map((row, index) => ({
      id: `listing-${row.id}`, clientProductId: `cp-${row.id}`,
      marketplace: index % 2 ? "ozon" as const : "wb" as const,
      article: `ART-${1000 + index}`, label: null, active: true,
    })),
    inventory: inventoryRows.map((row) => ({
      batchId: row.id, clientProductId: `cp-${row.id}`,
      clientId: `client-${row.client.toLowerCase()}`, productId: `product-${row.product.toLowerCase()}`,
      clientName: row.client, productName: row.product, batchCode: row.batch,
      receivedOn: row.receivedAt,
      status: row.status === "Уточняется" ? "reconciling" as const : "open" as const,
      expectedQuantity: row.unpacked + row.packed + row.defect + row.shipped,
      confirmedQuantity: row.status === "Уточняется" ? row.packed + row.defect + row.shipped : null,
      variance: row.status === "Уточняется" ? -row.unpacked : null,
      unpacked: row.unpacked, packed: row.packed, defect: row.defect,
      shipped: row.shipped, physical: row.unpacked + row.packed + row.defect,
    })),
    profiles: [
      profile,
      ...employees.map((item, index) => ({
        id: `employee-${item.id}`, name: item.name,
        role: (index === 2 ? "manager" : "worker") as "manager" | "worker",
        clientId: null, active: true,
      })),
    ],
    shifts: employees.map((item) => ({
      id: `shift-${item.id}`, workerId: `employee-${item.id}`,
      openedAt: "2026-08-01T09:00:00.000Z",
      closedAt: item.shift === "Открыта" ? null : "2026-08-01T17:00:00.000Z",
      forcedClosedBy: null,
    })),
    activities: [
      { id: "activity-packing", code: "packing", name: "Упаковка", active: true },
      { id: "activity-labeling", code: "labeling", name: "Маркировка", active: true },
      { id: "activity-assembly", code: "assembly", name: "Сборка", active: true },
      { id: "activity-defect", code: "defect", name: "Фиксация брака", active: true },
    ],
    tariffs: tariffs.map((item, index) => ({
      id: `tariff-${index}`, activityTypeId: `activity-${item.action.toLowerCase()}`,
      activityName: item.action, productId: item.product === "Любой товар" ? null : `product-${item.product.toLowerCase()}`,
      productName: item.product, price: item.price, effectiveFrom: "2026-08-01T00:00:00.000Z",
    })),
    workLogs: recentEntries.map((item) => ({
      id: item.id, sourceType: item.action === "Упаковка" ? "packing" : item.action === "Брак" ? "defect" : "work",
      workerId: `worker-${item.employee}`, workerName: item.employee,
      action: item.action, productName: item.product, quantity: item.quantity,
      rate: item.rate, amount: item.quantity * item.rate,
      marketplace: item.marketplace ? (item.marketplace === "WB" ? "wb" : item.marketplace === "Ozon" ? "ozon" : "yandex_market") : null,
      scheme: item.scheme?.toLowerCase() as "fbo" | "fbs" | null,
      createdAt: `2026-08-01T${item.time}:00.000Z`,
    })),
    tasks: tasks.map((item) => ({
      id: item.id, workerId: `worker-${item.employee}`, workerName: item.employee,
      clientProductId: null, productName: item.title, batchId: null, listingId: null,
      scheme: item.title.includes("FBS") ? "fbs" : "fbo", plannedQuantity: item.quantity,
      completedQuantity: item.completed, dueOn: "2026-08-01",
      priority: item.priority === "Высокий" ? 3 : 1, status: "in_progress", comment: null,
    })),
    receipts: [
      { id: "PR-018", clientId: "client-juzza", clientName: "JUZZA", status: "confirmed", receivedOn: "2026-07-30", quantity: 800, lineCount: 1, note: null, attachments: [], createdAt: "2026-07-30T10:00:00Z" },
      { id: "PR-019", clientId: "client-yulia", clientName: "Юля", status: "draft", receivedOn: "2026-08-01", quantity: 1200, lineCount: 1, note: null, attachments: [], createdAt: "2026-08-01T10:00:00Z" },
    ],
    shipments: [
      { id: "SHIP-024", clientId: "client-yulia", clientName: "Юля", marketplace: "wb", status: "draft", address: "Коледино, Троицкая 20", plannedOn: "2026-08-02", shippedAt: null, quantity: 430, lineCount: 2, createdAt: "2026-08-01T10:00:00Z" },
    ],
    serviceAdjustments: [],
    audit: [],
  };
}
