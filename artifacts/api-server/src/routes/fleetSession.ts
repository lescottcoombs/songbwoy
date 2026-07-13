import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { eq } from "drizzle-orm";
import { db, staffTable, partnersTable } from "@workspace/db";
import { GetSessionResponse } from "@workspace/api-zod";
import { findOrClaimPartnerUser } from "../middlewares/fleetAuth";

const router: IRouter = Router();

// Tells the frontend which portal (staff vs. partner) to render for the
// signed-in Clerk user, WITHOUT triggering staff auto-provisioning. If the
// frontend called GET /fleet/staff/me first, a partner's invited email would
// get silently auto-provisioned as an "ops" staff account (requireStaff
// creates one for any signed-in user it doesn't recognize) before we ever
// got a chance to check for a partner invite. This must be the first
// fleet-scoped request the frontend makes after sign-in.
router.get("/fleet/session", async (req, res): Promise<void> => {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const [staff] = await db.select().from(staffTable).where(eq(staffTable.clerkUserId, userId)).limit(1);
  if (staff) {
    res.json(GetSessionResponse.parse({ type: "staff", partner: null }));
    return;
  }

  const partnerUser = await findOrClaimPartnerUser(userId);
  if (partnerUser) {
    const [partner] = await db.select().from(partnersTable).where(eq(partnersTable.id, partnerUser.partnerId)).limit(1);
    res.json(
      GetSessionResponse.parse({
        type: "partner",
        partner: {
          partnerUserId: partnerUser.id,
          partnerId: partnerUser.partnerId,
          partnerName: partner?.name ?? "Unknown partner",
          orgId: partnerUser.orgId,
          name: partnerUser.name,
          email: partnerUser.email,
        },
      }),
    );
    return;
  }

  // Neither an existing staff account nor a claimable partner invite --
  // this is a genuinely new sign-in, which GET /fleet/staff/me will
  // auto-provision as staff.
  res.json(GetSessionResponse.parse({ type: "new_staff", partner: null }));
});

export default router;
