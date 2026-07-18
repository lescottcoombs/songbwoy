import { pgTable, serial, text, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { songbwoyArtistsTable } from "./songbwoyArtists";

// Link-in-bio page configuration per artist. One row per artist (upserted).
// slug is the public URL path: songbwoy.com/<slug>
// customLinks is stored as JSON text (array of {label, url} objects).
export const songbwoyLinkInBioTable = pgTable("songbwoy_link_in_bio", {
  id: serial("id").primaryKey(),
  artistId: integer("artist_id")
    .notNull()
    .unique()
    .references(() => songbwoyArtistsTable.id),
  clerkUserId: text("clerk_user_id").notNull(),
  slug: text("slug").notNull().unique(),
  showMusic: boolean("show_music").notNull().default(true),
  showVideos: boolean("show_videos").notNull().default(false),
  showMerch: boolean("show_merch").notNull().default(false),
  showTickets: boolean("show_tickets").notNull().default(false),
  showDonation: boolean("show_donation").notNull().default(false),
  merchUrl: text("merch_url"),
  ticketsUrl: text("tickets_url"),
  donationUrl: text("donation_url"),
  customLinks: text("custom_links").notNull().default("[]"), // JSON array
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyLinkInBioSchema = createInsertSchema(songbwoyLinkInBioTable).omit({
  id: true,
  updatedAt: true,
});
export type InsertSongbwoyLinkInBio = z.infer<typeof insertSongbwoyLinkInBioSchema>;
export type SongbwoyLinkInBio = typeof songbwoyLinkInBioTable.$inferSelect;
