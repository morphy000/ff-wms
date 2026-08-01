import type { InventoryRow } from "@/types/domain";

export function rowPhysicalStock(row: InventoryRow) {
  return row.unpacked + row.packed + row.defect;
}

export function summarizeInventory(rows: InventoryRow[]) {
  return rows.reduce(
    (totals, row) => ({
      physical: totals.physical + rowPhysicalStock(row),
      unpacked: totals.unpacked + row.unpacked,
      packed: totals.packed + row.packed,
      defect: totals.defect + row.defect,
      shipped: totals.shipped + row.shipped,
    }),
    { physical: 0, unpacked: 0, packed: 0, defect: 0, shipped: 0 },
  );
}

export function packFromBatch(
  rows: InventoryRow[],
  batchId: string,
  quantity: number,
) {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error("Количество должно быть положительным целым числом");
  }

  const batch = rows.find((row) => row.id === batchId);
  if (!batch) throw new Error("Партия не найдена");
  if (batch.unpacked < quantity) {
    throw new Error("В партии недостаточно неупакованного товара");
  }

  return rows.map((row) =>
    row.id === batchId
      ? { ...row, unpacked: row.unpacked - quantity, packed: row.packed + quantity }
      : row,
  );
}

export function oldestAvailableBatch(rows: InventoryRow[], product: string) {
  return rows
    .filter((row) => row.product === product && row.unpacked > 0 && row.status !== "Закрыта")
    .toSorted(
      (first, second) =>
        new Date(first.receivedAt).getTime() - new Date(second.receivedAt).getTime(),
    )[0];
}
