import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { organizationsTable } from "./organizations";

// Fleet-manager staff accounts, keyed by Clerk user id. Kept separate from
// Clerk's own user store because role-gated permissions (admin/ops/mechanic)
// are app-specific, not Clerk metadata.
export const staffTable = pgTable("fleet_staff", {
  id: serial("id").primaryKey(),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  name: text("name").notNull(),
  email: text("email"),
  role: text("role").notNull().default("ops"), // "admin" | "ops" | "mechanic"
  orgId: integer("org_id")
    .notNull()
    .references(() => organizationsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertStaffSchema = createInsertSchema(staffTable).omit({
  id: true,
  createdAt: true,
});
export type InsertStaff = z.infer<typeof insertStaffSchema>;
export type Staff = typeof staffTable.$inferSelect;
