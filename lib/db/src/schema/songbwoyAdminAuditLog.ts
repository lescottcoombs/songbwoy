import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const songbwoyAdminAuditLogTable = pgTable("songbwoy_admin_audit_log", {
  id: serial("id").primaryKey(),
  adminRole: text("admin_role").notNull(),
  adminLabel: text("admin_label"),
  action: text("action").notNull(),
  entityType: text("entity_type"),
  entityId: integer("entity_id"),
  entityLabel: text("entity_label"),
  previousValue: text("previous_value"),
  newValue: text("new_value"),
  reason: text("reason"),
  ipAddress: text("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SongbwoyAdminAuditLog = typeof songbwoyAdminAuditLogTable.$inferSelect;
