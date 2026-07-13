import { pgTable, serial, doublePrecision, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Business/merchant directory, spanning every Caribbean territory the routing
// data covers (see artifacts/api-server/src/lib/osm/territories.ts).
//
// Seeded in bulk from OpenStreetMap (source="osm") so each territory launches
// with broad coverage, but rows are meant to be owned and improved over time:
//   - a merchant signing up for rides/food/package delivery registers here
//     directly (source="merchant_registered"), which should be treated as
//     more authoritative than an OSM-derived row for the same place.
//   - `verified` marks a row a human/ops has confirmed (address, phone, category).
//   - `externalId` stores the OSM element id ("node/12345") for re-sync/dedup
//     when the OSM extract is periodically refreshed.
export const businessesTable = pgTable("businesses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(), // e.g. "restaurant", "pharmacy", "supermarket" -- see BUSINESS_CATEGORIES
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  address: text("address"),
  phone: text("phone"),
  website: text("website"),
  openingHours: text("opening_hours"),
  territory: text("territory").notNull(), // slug, e.g. "svg", "barbados" -- see territories.ts
  source: text("source").notNull(), // "osm" | "merchant_registered" | "google_places"
  externalId: text("external_id"), // e.g. OSM "node/123456", null for merchant-registered rows
  verified: boolean("verified").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBusinessSchema = createInsertSchema(businessesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertBusiness = z.infer<typeof insertBusinessSchema>;
export type Business = typeof businessesTable.$inferSelect;
