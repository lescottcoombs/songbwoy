import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const songbwoyAdminSettingsTable = pgTable("songbwoy_admin_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value"),
  label: text("label").notNull(),
  category: text("category").notNull(),
  inputType: text("input_type").notNull().default("text"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SongbwoyAdminSetting = typeof songbwoyAdminSettingsTable.$inferSelect;
