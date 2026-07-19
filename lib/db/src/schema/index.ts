// Export your models here. Add one export per file
// export * from "./posts";
//
// Each model/table should ideally be split into different files.
// Each model/table should define a Drizzle table, insert schema, and types:
//
//   import { pgTable, text, serial } from "drizzle-orm/pg-core";
//   import { createInsertSchema } from "drizzle-zod";
//   import { z } from "zod/v4";
//
//   export const postsTable = pgTable("posts", {
//     id: serial("id").primaryKey(),
//     title: text("title").notNull(),
//   });
//
//   export const insertPostSchema = createInsertSchema(postsTable).omit({ id: true });
//   export type InsertPost = z.infer<typeof insertPostSchema>;
//   export type Post = typeof postsTable.$inferSelect;

export * from "./tripSamples";
export * from "./businesses";
export * from "./organizations";
export * from "./staff";
export * from "./ratePlans";
export * from "./vehicles";
export * from "./zones";
export * from "./maintenanceLogs";
export * from "./rides";
export * from "./partners";
export * from "./partnerUsers";
export * from "./bookings";
export * from "./billing";
export * from "./partnerApplications";
export * from "./partnerNotifications";
export * from "./songbwoyArtists";
export * from "./songbwoyReleases";
export * from "./songbwoyRoyalties";
export * from "./songbwoyTeam";
export * from "./songbwoyNotifications";
export * from "./songbwoyFiles";
export * from "./songbwoyLinkInBio";
export * from "./songbwoySubscriptions";
export * from "./songbwoyCampaigns";
export * from "./songbwoyAdminAuditLog";
export * from "./songbwoyAdminSupport";
export * from "./songbwoyAdminNotificationTemplates";
export * from "./songbwoyAdminSettings";
export * from "./songbwoyAdminFuga";