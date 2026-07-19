import { pgTable, serial, text, boolean, timestamp } from "drizzle-orm/pg-core";

export const songbwoyAdminNotificationTemplatesTable = pgTable(
  "songbwoy_admin_notification_templates",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    channel: text("channel").notNull().default("email"),
    subject: text("subject"),
    body: text("body").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  }
);

export type SongbwoyAdminNotificationTemplate =
  typeof songbwoyAdminNotificationTemplatesTable.$inferSelect;
