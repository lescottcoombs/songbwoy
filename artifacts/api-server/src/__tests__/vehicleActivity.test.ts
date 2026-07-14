import { describe, expect, it } from "vitest";
import { diffVehicleChanges } from "../lib/vehicleActivity";
import type { Vehicle } from "@workspace/db";

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 1,
    code: "TRK-001",
    category: "truck",
    status: "available",
    batteryPercent: 100,
    lat: 13.15,
    lng: -61.2,
    locked: true,
    ownership: "partner",
    partnerId: 5,
    attributes: { licensePlate: "PJ-1000", dailyRate: 60 },
    ratePlanId: null,
    orgId: 1,
    lastPingAt: new Date(),
    lastEditedBySource: null,
    lastEditedByLabel: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("diffVehicleChanges", () => {
  it("records a top-level field change", () => {
    const existing = makeVehicle();
    const changes = diffVehicleChanges(existing, { status: "maintenance" }, undefined);
    expect(changes).toEqual({ status: { from: "available", to: "maintenance" } });
  });

  it("ignores fields resubmitted with their current value", () => {
    const existing = makeVehicle();
    const changes = diffVehicleChanges(existing, { status: "available", code: "TRK-001" }, undefined);
    expect(changes).toEqual({});
  });

  it("diffs attributes key-by-key instead of as one blob", () => {
    const existing = makeVehicle();
    const changes = diffVehicleChanges(existing, {}, { licensePlate: "PJ-1000", dailyRate: 75 });
    expect(changes).toEqual({ "attributes.dailyRate": { from: 60, to: 75 } });
  });

  it("combines a top-level field change with an attribute change", () => {
    const existing = makeVehicle();
    const changes = diffVehicleChanges(existing, { status: "maintenance" }, { licensePlate: "PJ-2000", dailyRate: 60 });
    expect(changes).toEqual({
      status: { from: "available", to: "maintenance" },
      "attributes.licensePlate": { from: "PJ-1000", to: "PJ-2000" },
    });
  });

  it("returns no changes when nothing differs", () => {
    const existing = makeVehicle();
    const changes = diffVehicleChanges(existing, {}, undefined);
    expect(changes).toEqual({});
  });
});
