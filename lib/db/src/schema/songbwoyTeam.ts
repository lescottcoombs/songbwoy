import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { songbwoyArtistsTable } from "./songbwoyArtists";

// People an artist has invited to collaborate on their account.
// Roles: manager | assistant | label | producer
// Permissions: view_only | upload | edit | admin
// Status starts at "pending" (invite sent) → "active" (accepted).
export const songbwoyTeamMembersTable = pgTable("songbwoy_team_members", {
  id: serial("id").primaryKey(),
  artistId: integer("artist_id")
    .notNull()
    .references(() => songbwoyArtistsTable.id),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role").notNull(),       // "manager" | "assistant" | "label" | "producer"
  permission: text("permission").notNull(), // "view_only" | "upload" | "edit" | "admin"
  status: text("status").notNull().default("pending"), // "pending" | "active"
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyTeamMemberSchema = createInsertSchema(songbwoyTeamMembersTable).omit({
  id: true,
  createdAt: true,
});
export type InsertSongbwoyTeamMember = z.infer<typeof insertSongbwoyTeamMemberSchema>;
export type SongbwoyTeamMember = typeof songbwoyTeamMembersTable.$inferSelect;
