import { pgTable, serial, text, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { songbwoyArtistsTable } from "./songbwoyArtists";

// Subscription plans available on Songbwoy. Seeded with Free/Pro/Elite.
export const songbwoyPlansTable = pgTable("songbwoy_plans", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(), // "free" | "pro" | "elite"
  name: text("name").notNull(),
  priceMonthly: integer("price_monthly_cents").notNull().default(0), // USD cents
  priceYearly: integer("price_yearly_cents").notNull().default(0),   // USD cents
  features: text("features").notNull().default("[]"), // JSON array of feature strings
  releaseLimit: integer("release_limit"), // null = unlimited
  highlighted: boolean("highlighted").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
});

export const insertSongbwoyPlanSchema = createInsertSchema(songbwoyPlansTable).omit({ id: true });
export type InsertSongbwoyPlan = z.infer<typeof insertSongbwoyPlanSchema>;
export type SongbwoyPlan = typeof songbwoyPlansTable.$inferSelect;

// Artist subscription tracking. One row per artist. Points to a plan.
export const songbwoyArtistSubscriptionsTable = pgTable("songbwoy_artist_subscriptions", {
  id: serial("id").primaryKey(),
  artistId: integer("artist_id")
    .notNull()
    .unique()
    .references(() => songbwoyArtistsTable.id),
  planId: integer("plan_id")
    .notNull()
    .references(() => songbwoyPlansTable.id),
  status: text("status").notNull().default("active"), // "active" | "trialing" | "past_due" | "canceled"
  billingCycle: text("billing_cycle").notNull().default("monthly"), // "monthly" | "yearly"
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSongbwoyArtistSubscriptionSchema = createInsertSchema(songbwoyArtistSubscriptionsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertSongbwoyArtistSubscription = z.infer<typeof insertSongbwoyArtistSubscriptionSchema>;
export type SongbwoyArtistSubscription = typeof songbwoyArtistSubscriptionsTable.$inferSelect;
