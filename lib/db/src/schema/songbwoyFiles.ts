import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { songbwoyArtistsTable } from "./songbwoyArtists";

// Artist file manager — uploaded assets: master files, artwork, videos, etc.
// File types: master | artwork | video | lyrics | contract | press_photo | document
export const songbwoyFilesTable = pgTable("songbwoy_files", {
  id: serial("id").primaryKey(),
  artistId: integer("artist_id")
    .notNull()
    .references(() => songbwoyArtistsTable.id),
  name: text("name").notNull(),
  fileType: text("file_type").notNull(), // "master" | "artwork" | "video" | "lyrics" | "contract" | "press_photo" | "document"
  url: text("url").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  mimeType: text("mime_type"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyFileSchema = createInsertSchema(songbwoyFilesTable).omit({
  id: true,
  createdAt: true,
});
export type InsertSongbwoyFile = z.infer<typeof insertSongbwoyFileSchema>;
export type SongbwoyFile = typeof songbwoyFilesTable.$inferSelect;
