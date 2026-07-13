#!/usr/bin/env tsx
/**
 * Seeds a small set of demo data for the partner portal: a couple of pending
 * public applications (for staff to review) and a couple of in-app
 * notifications for the existing demo partner (so its portal isn't empty on
 * first load). Safe to re-run -- skips if any application already exists.
 *
 * Run with: pnpm --filter @workspace/scripts exec tsx src/fleet/seed-partner-portal.ts
 */
import { eq } from "drizzle-orm";
import {
  db,
  organizationsTable,
  partnersTable,
  vehiclesTable,
  bookingsTable,
  partnerApplicationsTable,
  partnerNotificationsTable,
  pool,
} from "@workspace/db";

async function main() {
  const [existing] = await db.select().from(partnerApplicationsTable).limit(1);
  if (existing) {
    console.log("Partner portal data already seeded, skipping.");
    return;
  }

  const [org] = await db.select().from(organizationsTable).where(eq(organizationsTable.slug, "st-vincent-ops")).limit(1);
  if (!org) {
    console.log("No regional org found -- run seed-multi-org.ts first.");
    return;
  }

  await db.insert(partnerApplicationsTable).values([
    {
      orgId: org.id,
      companyName: "Breezeway Bikes Co-op",
      contactName: "Marlon Fitz",
      contactEmail: "marlon@breezewaybikes.example",
      contactPhone: "+1-784-555-0142",
      categoriesInterested: "ebike, escooter",
      message: "We run a small e-bike fleet on the waterfront and would like to list a dozen units.",
      status: "pending",
    },
    {
      orgId: org.id,
      companyName: "Grenadines Equipment Hire",
      contactName: "Odalys Providence",
      contactEmail: "odalys@grenadinesequip.example",
      contactPhone: null,
      categoriesInterested: "equipment, truck",
      message: null,
      status: "pending",
    },
  ]);
  console.log("Seeded 2 pending partner applications.");

  const [partner] = await db.select().from(partnersTable).where(eq(partnersTable.orgId, org.id)).limit(1);
  if (!partner) {
    console.log("No existing partner found -- skipping notification seed.");
    return;
  }

  const [vehicle] = await db.select().from(vehiclesTable).where(eq(vehiclesTable.partnerId, partner.id)).limit(1);
  const [booking] = vehicle
    ? await db.select().from(bookingsTable).where(eq(bookingsTable.vehicleId, vehicle.id)).limit(1)
    : [];

  await db.insert(partnerNotificationsTable).values([
    {
      partnerId: partner.id,
      orgId: org.id,
      type: "listing_edited_by_staff",
      severity: "info",
      title: `Staff updated ${vehicle?.code ?? "a vehicle"}'s listing`,
      message: "Staff changed: status.",
      vehicleId: vehicle?.id ?? null,
      isRead: false,
    },
    {
      partnerId: partner.id,
      orgId: org.id,
      type: "booking_created",
      severity: "info",
      title: `${vehicle?.code ?? "A vehicle"} was booked`,
      message: `Prepare ${vehicle?.code ?? "the vehicle"} for pickup -- a new booking was made.`,
      vehicleId: vehicle?.id ?? null,
      bookingId: booking?.id ?? null,
      isRead: true,
    },
  ]);
  console.log(`Seeded 2 notifications for partner "${partner.name}".`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
