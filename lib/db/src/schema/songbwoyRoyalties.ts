import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { songbwoyArtistsTable } from "./songbwoyArtists";

// Monthly royalty summary per artist, keyed by year-month.
// Amounts in USD cents. Populated by a periodic import job (or seed data for demo).
export const songbwoyRoyaltiesTable = pgTable("songbwoy_royalties", {
  id: serial("id").primaryKey(),
  artistId: integer("artist_id")
    .notNull()
    .references(() => songbwoyArtistsTable.id),
  yearMonth: text("year_month").notNull(), // "2025-06"
  platform: text("platform").notNull(),   // "spotify", "apple_music", etc.
  streamCount: integer("stream_count").notNull().default(0),
  amountCents: integer("amount_cents").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyRoyaltySchema = createInsertSchema(songbwoyRoyaltiesTable).omit({
  id: true,
  createdAt: true,
});
export type InsertSongbwoyRoyalty = z.infer<typeof insertSongbwoyRoyaltySchema>;
export type SongbwoyRoyalty = typeof songbwoyRoyaltiesTable.$inferSelect;

// Payout requests initiated by artists. Status transitions:
//   pending → processing → completed|failed
export const songbwoyPayoutsTable = pgTable("songbwoy_payouts", {
  id: serial("id").primaryKey(),
  artistId: integer("artist_id")
    .notNull()
    .references(() => songbwoyArtistsTable.id),
  amountCents: integer("amount_cents").notNull(),
  currency: text("currency").notNull().default("USD"),
  // "pending" | "processing" | "completed" | "failed"
  status: text("status").notNull().default("pending"),
  method: text("method").notNull(), // "bank_transfer" | "paypal" | "vonzuu_pay"
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyPayoutSchema = createInsertSchema(songbwoyPayoutsTable).omit({
  id: true,
  completedAt: true,
  createdAt: true,
});
export type InsertSongbwoyPayout = z.infer<typeof insertSongbwoyPayoutSchema>;
export type SongbwoyPayout = typeof songbwoyPayoutsTable.$inferSelect;
