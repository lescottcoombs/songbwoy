import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";

export const songbwoyAdminSupportTicketsTable = pgTable("songbwoy_admin_support_tickets", {
  id: serial("id").primaryKey(),
  ticketNumber: text("ticket_number").notNull().unique(),
  artistId: integer("artist_id"),
  artistName: text("artist_name"),
  subject: text("subject").notNull(),
  category: text("category").notNull().default("other"),
  priority: text("priority").notNull().default("normal"),
  status: text("status").notNull().default("new"),
  assignedTo: text("assigned_to"),
  relatedReleaseId: integer("related_release_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const songbwoyAdminSupportMessagesTable = pgTable("songbwoy_admin_support_messages", {
  id: serial("id").primaryKey(),
  ticketId: integer("ticket_id").notNull(),
  senderType: text("sender_type").notNull(),
  senderName: text("sender_name").notNull(),
  body: text("body").notNull(),
  isInternal: boolean("is_internal").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SongbwoyAdminSupportTicket = typeof songbwoyAdminSupportTicketsTable.$inferSelect;
export type SongbwoyAdminSupportMessage = typeof songbwoyAdminSupportMessagesTable.$inferSelect;
