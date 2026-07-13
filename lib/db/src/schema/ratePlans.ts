import { pgTable, serial, text, doublePrecision, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { organizationsTable } from "./organizations";

export const ratePlansTable = pgTable("fleet_rate_plans", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  unlockFee: doublePrecision("unlock_fee").notNull().default(0),
  perMinuteRate: doublePrecision("per_minute_rate").notNull().default(0),
  passPrice: doublePrecision("pass_price"),
  passDurationDays: integer("pass_duration_days"),
  isActive: boolean("is_active").notNull().default(true),
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertRatePlanSchema = createInsertSchema(ratePlansTable).omit({
  id: true,
  createdAt: true,
});
export type InsertRatePlan = z.infer<typeof insertRatePlanSchema>;
export type RatePlan = typeof ratePlansTable.$inferSelect;
