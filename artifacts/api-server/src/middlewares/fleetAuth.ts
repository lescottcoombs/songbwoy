import type { NextFunction, Request, Response } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { eq, count, isNull, and, sql } from "drizzle-orm";
import {
  db,
  staffTable,
  organizationsTable,
  partnerUsersTable,
  type Staff,
  type Organization,
  type PartnerUser,
} from "@workspace/db";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      staff?: Staff;
      /** The organization this request operates within (defaults to req.staff's home org, or an X-Org-Id header selecting a descendant). */
      orgId?: number;
      /** req.staff's home org plus every descendant -- the set of orgs this staff member is allowed to act within. */
      allowedOrgIds?: number[];
      /** True when req.staff's home org has at least one child, i.e. this is head-office-level staff. */
      isHeadOffice?: boolean;
      /** Set by requirePartnerUser: the signed-in partner portal user, scoped to a single partner company. */
      partnerUser?: PartnerUser;
    }
  }
}

/** Finds (or creates, on a totally fresh database) the single root organization -- the one with no parent. */
async function getOrCreateRootOrg(): Promise<Organization> {
  const [root] = await db.select().from(organizationsTable).where(isNull(organizationsTable.parentOrgId)).limit(1);
  if (root) return root;

  const [created] = await db
    .insert(organizationsTable)
    .values({ name: "Head Office", slug: "head-office", parentOrgId: null })
    .returning();
  return created!;
}

/** Every org id reachable from rootId by walking down parent -> children links (rootId included). */
async function getDescendantOrgIds(rootId: number): Promise<number[]> {
  const all = await db.select({ id: organizationsTable.id, parentOrgId: organizationsTable.parentOrgId }).from(organizationsTable);
  const childrenByParent = new Map<number, number[]>();
  for (const o of all) {
    if (o.parentOrgId != null) {
      childrenByParent.set(o.parentOrgId, [...(childrenByParent.get(o.parentOrgId) ?? []), o.id]);
    }
  }

  const result: number[] = [];
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    result.push(id);
    for (const childId of childrenByParent.get(id) ?? []) queue.push(childId);
  }
  return result;
}

/**
 * Requires a signed-in Clerk user and resolves (auto-provisioning on first
 * sign-in) their fleet_staff record onto req.staff. The very first staff
 * record ever created becomes "admin" of the (auto-created) root org; every
 * later account defaults to "ops" in that same root org until an admin
 * reassigns it (self-service org signup is out of scope).
 *
 * Also resolves the organization context for the request: req.orgId is the
 * org this request should read/write (the caller's home org by default, or
 * a descendant org selected via the X-Org-Id header), and req.allowedOrgIds
 * is the full set of orgs (home + descendants) the caller may act within.
 */
export async function requireStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  let staff = (await db.select().from(staffTable).where(eq(staffTable.clerkUserId, userId)).limit(1))[0];

  if (!staff) {
    const [{ value: staffCount }] = await db.select({ value: count() }).from(staffTable);
    const role = staffCount === 0 ? "admin" : "ops";
    const rootOrg = await getOrCreateRootOrg();

    const user = await clerkClient.users.getUser(userId);
    const name =
      [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.primaryEmailAddress?.emailAddress ||
      "Unnamed staff";
    const email = user.primaryEmailAddress?.emailAddress ?? null;

    const [created] = await db
      .insert(staffTable)
      .values({ clerkUserId: userId, name, email, role, orgId: rootOrg.id })
      .returning();
    staff = created!;
  }

  req.staff = staff;

  const allowedOrgIds = await getDescendantOrgIds(staff.orgId);
  req.allowedOrgIds = allowedOrgIds;
  req.isHeadOffice = allowedOrgIds.length > 1;

  const requestedOrgIdRaw = req.header("x-org-id");
  let orgId = staff.orgId;
  if (requestedOrgIdRaw !== undefined) {
    const requestedOrgId = Number(requestedOrgIdRaw);
    if (!Number.isInteger(requestedOrgId) || !allowedOrgIds.includes(requestedOrgId)) {
      res.status(403).json({ error: "Not authorized for this organization" });
      return;
    }
    orgId = requestedOrgId;
  }
  req.orgId = orgId;

  next();
}

/** Restricts a route to one or more fleet_staff roles. Mount after requireStaff. */
export function requireRole(...roles: Array<"admin" | "ops" | "mechanic">) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.staff || !roles.includes(req.staff.role as "admin" | "ops" | "mechanic")) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    next();
  };
}

/**
 * Looks up (and, if a matching pending invite exists, claims) the
 * fleet_partner_users record for the signed-in Clerk user. Unlike staff,
 * partner accounts are never auto-provisioned from a bare sign-in -- a row
 * must already exist, created by a staff member inviting that email. This
 * is shared by requirePartnerUser and the /fleet/session lookup so both
 * agree on how an invite gets claimed.
 */
export async function findOrClaimPartnerUser(clerkUserId: string): Promise<PartnerUser | null> {
  const existing = (
    await db.select().from(partnerUsersTable).where(eq(partnerUsersTable.clerkUserId, clerkUserId)).limit(1)
  )[0];
  if (existing) return existing;

  const user = await clerkClient.users.getUser(clerkUserId);
  const email = user.primaryEmailAddress?.emailAddress;
  if (!email) return null;

  const [pending] = await db
    .select()
    .from(partnerUsersTable)
    .where(and(isNull(partnerUsersTable.clerkUserId), sql`lower(${partnerUsersTable.email}) = lower(${email})`))
    .limit(1);
  if (!pending) return null;

  const [claimed] = await db
    .update(partnerUsersTable)
    .set({ clerkUserId })
    .where(eq(partnerUsersTable.id, pending.id))
    .returning();
  return claimed ?? null;
}

/**
 * Requires a signed-in Clerk user with a claimed (or claimable) partner
 * portal invite. Sets req.partnerUser and scopes req.orgId to that user's
 * partner's org -- there is no X-Org-Id override here, a partner user can
 * never act outside the single org their invite was created in.
 */
export async function requirePartnerUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const partnerUser = await findOrClaimPartnerUser(userId);
  if (!partnerUser) {
    res.status(403).json({ error: "No partner portal account for this user" });
    return;
  }

  req.partnerUser = partnerUser;
  req.orgId = partnerUser.orgId;
  next();
}
