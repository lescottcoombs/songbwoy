import { describe, expect, it } from "vitest";
import { validateVehicleAttributes, validatePartnerVehicleAttributes } from "../lib/vehicleAttributes";

describe("validateVehicleAttributes", () => {
  it("allows an empty attributes object for every category", () => {
    for (const category of ["escooter", "ebike", "car", "truck", "equipment"] as const) {
      const result = validateVehicleAttributes(category, {});
      expect(result.error).toBeUndefined();
      expect(result.data).toEqual({});
    }
  });

  it("accepts licensePlate/dailyRate for car and truck", () => {
    const result = validateVehicleAttributes("car", { licensePlate: "PJ-1234", dailyRate: 55 });
    expect(result.error).toBeUndefined();
    expect(result.data).toEqual({ licensePlate: "PJ-1234", dailyRate: 55 });
  });

  it("rejects licensePlate for equipment", () => {
    const result = validateVehicleAttributes("equipment", { licensePlate: "PJ-1234" });
    expect(result.error).toBeDefined();
  });

  it("rejects any attributes for escooter/ebike", () => {
    const result = validateVehicleAttributes("escooter", { licensePlate: "PJ-1234" });
    expect(result.error).toBeDefined();
  });

  it("rejects a negative dailyRate", () => {
    const result = validateVehicleAttributes("truck", { dailyRate: -5 });
    expect(result.error).toBeDefined();
  });

  it("treats a missing attributes object as empty", () => {
    const result = validateVehicleAttributes("car", undefined);
    expect(result.error).toBeUndefined();
    expect(result.data).toEqual({});
  });
});

describe("validatePartnerVehicleAttributes", () => {
  it("allows a partner to set licensePlate/dailyRate", () => {
    const result = validatePartnerVehicleAttributes("car", { licensePlate: "PJ-1234", dailyRate: 40 });
    expect(result.error).toBeUndefined();
  });

  it("rejects keys outside the partner-editable allowlist even if valid for the category", () => {
    const result = validatePartnerVehicleAttributes("car", { vin: "1HGCM82633A004352" } as Record<string, unknown>);
    expect(result.error).toContain("vin");
  });
});
