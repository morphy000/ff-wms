import { describe, expect, it } from "vitest";
import { oldestAvailableBatch, packFromBatch, summarizeInventory } from "./inventory";
import type { InventoryRow } from "@/types/domain";

const rows: InventoryRow[] = [
  { id: "new", client: "Юля", product: "Вакука", batch: "Б", receivedAt: "2026-07-25", unpacked: 100, packed: 20, defect: 2, shipped: 0, status: "Открыта" },
  { id: "old", client: "Юля", product: "Вакука", batch: "А", receivedAt: "2026-07-20", unpacked: 30, packed: 50, defect: 1, shipped: 20, status: "Открыта" },
];

describe("inventory ledger helpers", () => {
  it("keeps physical stock unchanged while packing", () => {
    const before = summarizeInventory(rows);
    const updated = packFromBatch(rows, "old", 20);
    const after = summarizeInventory(updated);

    expect(after.physical).toBe(before.physical);
    expect(after.unpacked).toBe(before.unpacked - 20);
    expect(after.packed).toBe(before.packed + 20);
  });

  it("suggests the oldest open batch with available stock", () => {
    expect(oldestAvailableBatch(rows, "Вакука")?.id).toBe("old");
  });

  it("does not allow packing more than is available", () => {
    expect(() => packFromBatch(rows, "old", 31)).toThrow("недостаточно");
  });
});
