import { describe, expect, it } from "vitest";
import { defectSchema, packingSchema, profileSchema, shipmentSchema } from "./schemas";

const uuid = "550e8400-e29b-41d4-a716-446655440000";

describe("operation validation", () => {
  it("rejects zero and negative packing quantities", () => {
    const base = { batchId: uuid, listingId: uuid, scheme: "fbo" as const };
    expect(packingSchema.safeParse({ ...base, quantity: 0 }).success).toBe(false);
    expect(packingSchema.safeParse({ ...base, quantity: -1 }).success).toBe(false);
    expect(packingSchema.safeParse({ ...base, quantity: 10 }).success).toBe(true);
  });

  it("requires a meaningful defect reason", () => {
    const result = defectSchema.safeParse({
      batchId: uuid, sourceBucket: "unpacked", quantity: 1, reason: "   ",
    });
    expect(result.success).toBe(false);
  });

  it("requires a client link only for client accounts", () => {
    const base = { email: "user@example.com", password: "password1", fullName: "User" };
    expect(profileSchema.safeParse({ ...base, role: "client", clientId: null }).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, role: "worker", clientId: uuid }).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, role: "client", clientId: uuid }).success).toBe(true);
  });

  it("does not allow an empty shipment", () => {
    const result = shipmentSchema.safeParse({
      clientId: uuid, marketplace: "wb", address: "Коледино", plannedOn: "2026-08-02", lines: [],
    });
    expect(result.success).toBe(false);
  });
});
