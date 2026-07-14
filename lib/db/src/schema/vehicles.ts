import { pgTable, serial, text, integer, doublePrecision, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { ratePlansTable } from "./ratePlans";
import { organizationsTable } from "./organizations";
import { partnersTable } from "./partners";

// A single asset in the fleet -- an escooter/e-bike, car, truck, or piece of
// equipment. Location/battery are updated by hardware pings (or manual ops
// corrections) via PATCH /fleet/vehicles/:id. Cars/trucks/equipment can be
// the org's own in-house asset or supplied by a named external partner.
export const vehiclesTable = pgTable("fleet_vehicles", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(), // e.g. "SCT-014", printed on the unit or plate
  category: text("category").notNull().default("escooter"), // escooter | ebike | car | truck | equipment
  status: text("status").notNull().default("available"), // available | in_ride | low_battery | maintenance | out_of_service
  batteryPercent: integer("battery_percent").notNull().default(100), // meaningful for escooter/ebike only
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  locked: boolean("locked").notNull().default(true),
  ownership: text("ownership").notNull().default("in_house"), // in_house | partner
  partnerId: integer("partner_id").references(() => partnersTable.id),
  // Category-specific fields (e.g. licensePlate/dailyRate for car/truck/equipment).
  // Which keys are valid per category is enforced in application code
  // (see attributes.ts in the API server), not by the DB schema, so new
  // per-category attributes don't require a migration.
  attributes: jsonb("attributes").$type<Record<string, string | number | boolean | null>>().notNull().default({}),
  ratePlanId: integer("rate_plan_id").references(() => ratePlansTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  lastPingAt: timestamp("last_ping_at", { withTimezone: true }).notNull().defaultNow(),
  // Denormalized "who touched this last" so the vehicles list can show it at a
  // glance without joining the activity log below. Null until the vehicle's
  // first PATCH (e.g. a freshly-created or bulk-imported vehicle).
  lastEditedBySource: text("last_edited_by_source"), // "staff" | "partner"
  lastEditedByLabel: text("last_edited_by_label"), // e.g. staff member name or partner name
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertVehicleSchema = createInsertSchema(vehiclesTable).omit({
  id: true,
  lastPingAt: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertVehicle = z.infer<typeof insertVehicleSchema>;
export type Vehicle = typeof vehiclesTable.$inferSelect;

// Append-only audit trail of edits to a vehicle listing -- lets staff see
// *when* and *by whom* (staff vs. the supplying partner) a vehicle's fields
// changed, since partners can now edit their own listings directly
// (see fleetPartnerPortal.ts) without staff necessarily noticing a diff.
export const vehicleActivityTable = pgTable("fleet_vehicle_activity", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehiclesTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  source: text("source").notNull(), // "staff" | "partner"
  actorLabel: text("actor_label").notNull(), // display name of whoever made the change
  // Only the fields that actually changed, e.g. { "status": { "from": "available", "to": "maintenance" } }
  changes: jsonb("changes").$type<Record<string, { from: unknown; to: unknown }>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertVehicleActivitySchema = createInsertSchema(vehicleActivityTable).omit({
  id: true,
  createdAt: true,
});
export type InsertVehicleActivity = z.infer<typeof insertVehicleActivitySchema>;
export type VehicleActivity = typeof vehicleActivityTable.$inferSelect;
