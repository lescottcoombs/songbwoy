import { db, partnersTable, partnerUsersTable } from "@workspace/db";

async function main() {
  const partners = await db.select().from(partnersTable);
  console.log("PARTNERS:", JSON.stringify(partners, null, 2));
  const users = await db.select().from(partnerUsersTable);
  console.log("PARTNER_USERS:", JSON.stringify(users, null, 2));
}

main().then(() => process.exit(0));
