import { pgTable, serial, text, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { songbwoyArtistsTable } from "./songbwoyArtists";

// In-app notifications for artists. One row per event, per artist.
// Types: release_live | payout_completed | split_invite | ai_score_ready |
//        team_joined | distribution_update | royalty_statement | promo_tip
export const songbwoyNotificationsTable = pgTable("songbwoy_notifications", {
  id: serial("id").primaryKey(),
  artistId: integer("artist_id")
    .notNull()
    .references(() => songbwoyArtistsTable.id),
  type: text("type").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyNotificationSchema = createInsertSchema(songbwoyNotificationsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertSongbwoyNotification = z.infer<typeof insertSongbwoyNotificationSchema>;
export type SongbwoyNotification = typeof songbwoyNotificationsTable.$inferSelect;
