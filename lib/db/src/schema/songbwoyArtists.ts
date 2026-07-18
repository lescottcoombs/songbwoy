import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// One row per Clerk user who has signed into Songbwoy. Created on first login.
// artistName is required; all social/contact fields are optional.
export const songbwoyArtistsTable = pgTable("songbwoy_artists", {
  id: serial("id").primaryKey(),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  artistName: text("artist_name").notNull(),
  bio: text("bio"),
  website: text("website"),
  bookingEmail: text("booking_email"),
  managerName: text("manager_name"),
  avatarUrl: text("avatar_url"),
  spotifyUrl: text("spotify_url"),
  appleUrl: text("apple_url"),
  tiktokUrl: text("tiktok_url"),
  instagramUrl: text("instagram_url"),
  facebookUrl: text("facebook_url"),
  twitterUrl: text("twitter_url"),
  youtubeUrl: text("youtube_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyArtistSchema = createInsertSchema(songbwoyArtistsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertSongbwoyArtist = z.infer<typeof insertSongbwoyArtistSchema>;
export type SongbwoyArtist = typeof songbwoyArtistsTable.$inferSelect;
