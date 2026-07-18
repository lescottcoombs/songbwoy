import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { songbwoyArtistsTable } from "./songbwoyArtists";
import { songbwoyReleasesTable } from "./songbwoyReleases";

/**
 * One campaign per release (or standalone). Tracks the full pre/post release
 * marketing lifecycle as a collection of checklist tasks.
 */
export const songbwoyCampaignsTable = pgTable("songbwoy_campaigns", {
  id: serial("id").primaryKey(),
  artistId: integer("artist_id")
    .notNull()
    .references(() => songbwoyArtistsTable.id, { onDelete: "cascade" }),
  releaseId: integer("release_id")
    .references(() => songbwoyReleasesTable.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  releaseDate: text("release_date"),          // ISO date string (YYYY-MM-DD)
  status: text("status").notNull().default("active"), // active | completed | archived
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * Individual checklist tasks within a campaign. Each task belongs to a
 * category (artwork, pre_save, press, social, dj_servicing, radio,
 * playlist, music_video, release_day, custom) and has a lifecycle status.
 */
export const songbwoyCampaignTasksTable = pgTable("songbwoy_campaign_tasks", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => songbwoyCampaignsTable.id, { onDelete: "cascade" }),
  category: text("category").notNull(),       // one of the category keys above
  label: text("label").notNull(),
  description: text("description"),
  status: text("status").notNull().default("todo"), // todo | in_progress | done | skipped
  dueDate: text("due_date"),                  // ISO date string
  notes: text("notes"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
