import type { NextFunction, Request, Response } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { eq, count } from "drizzle-orm";
import { db, staffTable, type Staff } from "@workspace/db";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      staff?: Staff;
    }
  }
}

/**
 * Requires a signed-in Clerk user and resolves (auto-provisioning on first
 * sign-in) their fleet_staff record onto req.staff. The very first staff
 * record ever created becomes "admin"; every later one defaults to "ops".
 */
export async function requireStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const [existing] = await db.select().from(staffTable).where(eq(staffTable.clerkUserId, userId)).limit(1);
  if (existing) {
    req.staff = existing;
    next();
    return;
  }

  const [{ value: staffCount }] = await db.select({ value: count() }).from(staffTable);
  const role = staffCount === 0 ? "admin" : "ops";

  const user = await clerkClient.users.getUser(userId);
  const name =
    [user.firstName, user.lastName].filter(Boolean).join(" ") ||
    user.primaryEmailAddress?.emailAddress ||
    "Unnamed staff";
  const email = user.primaryEmailAddress?.emailAddress ?? null;

  const [created] = await db
    .insert(staffTable)
    .values({ clerkUserId: userId, name, email, role })
    .returning();

  req.staff = created;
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
