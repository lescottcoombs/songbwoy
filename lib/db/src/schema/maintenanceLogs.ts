import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { vehiclesTable } from "./vehicles";
import { staffTable } from "./staff";
import { organizationsTable } from "./organizations";

export const maintenanceLogsTable = pgTable("fleet_maintenance_logs", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehiclesTable.id),
  type: text("type").notNull(), // battery_swap | repair | inspection | other
  notes: text("notes"),
  performedByStaffId: integer("performed_by_staff_id").references(() => staffTable.id),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  performedAt: timestamp("performed_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertMaintenanceLogSchema = createInsertSchema(maintenanceLogsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertMaintenanceLog = z.infer<typeof insertMaintenanceLogSchema>;
export type MaintenanceLog = typeof maintenanceLogsTable.$inferSelect;
