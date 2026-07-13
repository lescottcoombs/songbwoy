#!/usr/bin/env tsx
/**
 * Invites a test contact (by email) into the self-service partner portal
 * for the demo partner "Island Auto Rentals Ltd". Mirrors what the staff
 * invite flow does: creates a fleet_partner_users row with clerkUserId left
 * null, which gets claimed automatically the first time that email signs in
 * via Clerk. Safe to re-run -- skips if the email is already invited.
 *
 * Run with: pnpm --filter @workspace/scripts exec tsx src/fleet/seed-test-partner-invite.ts
 */
import { eq, sql } from "drizzle-orm";
import { db, partnersTable, partnerUsersTable, pool } from "@workspace/db";

const TEST_EMAIL = "vonzuueats@gmail.com";
const PARTNER_NAME = "Island Auto Rentals Ltd";

async function main() {
  const [existing] = await db
    .select()
    .from(partnerUsersTable)
    .where(sql`lower(${partnerUsersTable.email}) = lower(${TEST_EMAIL})`)
    .limit(1);
  if (existing) {
    console.log("Already invited:", JSON.stringify(existing));
    return;
  }

  const [partner] = await db.select().from(partnersTable).where(eq(partnersTable.name, PARTNER_NAME)).limit(1);
  if (!partner) {
    console.log(`No partner named "${PARTNER_NAME}" found -- aborting.`);
    return;
  }

  const [created] = await db
    .insert(partnerUsersTable)
    .values({
      email: TEST_EMAIL,
      name: "Test Partner Contact",
      partnerId: partner.id,
      orgId: partner.orgId,
    })
    .returning();
  console.log("Created invite:", JSON.stringify(created));
}

main().then(() => pool.end());
