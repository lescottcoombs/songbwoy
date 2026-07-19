import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const songbwoyAdminFugaTable = pgTable("songbwoy_admin_fuga", {
  id: serial("id").primaryKey(),
  releaseId: integer("release_id").notNull().unique(),
  fugaProductId: text("fuga_product_id"),
  fugaStatus: text("fuga_status").notNull().default("pending"),
  submissionDate: timestamp("submission_date", { withTimezone: true }),
  assignedOperator: text("assigned_operator"),
  deliveryNotes: text("delivery_notes"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SongbwoyAdminFuga = typeof songbwoyAdminFugaTable.$inferSelect;
