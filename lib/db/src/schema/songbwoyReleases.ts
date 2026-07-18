import { pgTable, serial, text, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { songbwoyArtistsTable } from "./songbwoyArtists";

// A single track/single/EP/album release uploaded by an artist.
// dsps is stored as comma-separated platform IDs; status drives the release
// lifecycle (draft → scheduled|submitted → live → archived).
export const songbwoyReleasesTable = pgTable("songbwoy_releases", {
  id: serial("id").primaryKey(),
  clerkUserId: text("clerk_user_id").notNull(),
  artistId: integer("artist_id")
    .notNull()
    .references(() => songbwoyArtistsTable.id),
  title: text("title").notNull(),
  version: text("version"),
  language: text("language"),
  genre: text("genre"),
  mood: text("mood"),
  explicit: boolean("explicit").notNull().default(false),
  lyrics: text("lyrics"),
  isrc: text("isrc"),
  upc: text("upc"),
  writers: text("writers"),
  producers: text("producers"),
  publisher: text("publisher"),
  copyright: text("copyright"),
  composer: text("composer"),
  featuredArtists: text("featured_artists"),
  audioUrl: text("audio_url"),
  artworkUrl: text("artwork_url"),
  // "spotify,apple_music,tidal,deezer,youtube_music,amazon_music,pandora,tiktok"
  dsps: text("dsps").notNull().default(""),
  // "draft" | "scheduled" | "submitted" | "live" | "archived"
  status: text("status").notNull().default("draft"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  // AI release score (0–100), computed on demand
  releaseScore: integer("release_score"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyReleaseSchema = createInsertSchema(songbwoyReleasesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertSongbwoyRelease = z.infer<typeof insertSongbwoyReleaseSchema>;
export type SongbwoyRelease = typeof songbwoyReleasesTable.$inferSelect;

// Royalty split recipients for a single release. Percentages must sum to 100.
// The artist themselves should have a row; the remaining % is shared among collaborators.
export const songbwoyReleaseSplitsTable = pgTable("songbwoy_release_splits", {
  id: serial("id").primaryKey(),
  releaseId: integer("release_id")
    .notNull()
    .references(() => songbwoyReleasesTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email"),
  role: text("role").notNull(), // "artist" | "producer" | "songwriter" | "publisher" | etc.
  percentage: integer("percentage").notNull(), // 0–100, stored as integer percent
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyReleaseSplitSchema = createInsertSchema(songbwoyReleaseSplitsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertSongbwoyReleaseSplit = z.infer<typeof insertSongbwoyReleaseSplitSchema>;
export type SongbwoyReleaseSplit = typeof songbwoyReleaseSplitsTable.$inferSelect;
