import { Router } from "express";
import {
  db,
  songbwoyArtistsTable,
  songbwoyReleasesTable,
  songbwoyReleaseSplitsTable,
  songbwoyRoyaltiesTable,
  songbwoyPayoutsTable,
  songbwoyPlansTable,
  songbwoyArtistSubscriptionsTable,
  songbwoyTeamMembersTable,
  songbwoyNotificationsTable,
  songbwoyAdminAuditLogTable,
  songbwoyAdminSupportTicketsTable,
  songbwoyAdminSupportMessagesTable,
  songbwoyAdminNotificationTemplatesTable,
  songbwoyAdminSettingsTable,
  songbwoyAdminFugaTable,
} from "@workspace/db";
import { eq, desc, count, sum, like, or, ilike, and, sql } from "drizzle-orm";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function getAdminRole(req: Parameters<Parameters<typeof router.get>[1]>[0]) {
  return (req.headers["x-admin-role"] as string) ?? "super";
}

async function logAudit(params: {
  adminRole: string;
  action: string;
  entityType?: string;
  entityId?: number;
  entityLabel?: string;
  previousValue?: unknown;
  newValue?: unknown;
  reason?: string;
}) {
  try {
    await db.insert(songbwoyAdminAuditLogTable).values({
      adminRole: params.adminRole,
      adminLabel: params.adminRole.charAt(0).toUpperCase() + params.adminRole.slice(1) + " Admin",
      action: params.action,
      entityType: params.entityType ?? null,
      entityId: params.entityId ?? null,
      entityLabel: params.entityLabel ?? null,
      previousValue: params.previousValue ? JSON.stringify(params.previousValue) : null,
      newValue: params.newValue ? JSON.stringify(params.newValue) : null,
      reason: params.reason ?? null,
    });
  } catch {
    // Non-fatal — don't block the response
  }
}

// ── Platform stats ────────────────────────────────────────────────────────────
router.get("/songbwoy/admin/stats", async (_req, res) => {
  const [artistCount] = await db.select({ n: count() }).from(songbwoyArtistsTable);
  const [releaseCount] = await db.select({ n: count() }).from(songbwoyReleasesTable);

  const releasesByStatusRows = await db
    .select({ status: songbwoyReleasesTable.status, n: count() })
    .from(songbwoyReleasesTable)
    .groupBy(songbwoyReleasesTable.status);

  const [royaltyTotal] = await db
    .select({ total: sum(songbwoyRoyaltiesTable.amountCents) })
    .from(songbwoyRoyaltiesTable);

  const [pendingPayoutsRow] = await db
    .select({ n: count() })
    .from(songbwoyPayoutsTable)
    .where(eq(songbwoyPayoutsTable.status, "pending"));

  const [activeSubsRow] = await db
    .select({ n: count() })
    .from(songbwoyArtistSubscriptionsTable)
    .where(eq(songbwoyArtistSubscriptionsTable.status, "active"));

  const [openTickets] = await db
    .select({ n: count() })
    .from(songbwoyAdminSupportTicketsTable)
    .where(sql`${songbwoyAdminSupportTicketsTable.status} NOT IN ('resolved', 'closed')`);

  const revenueByMonth = await db
    .select({
      yearMonth: songbwoyRoyaltiesTable.yearMonth,
      totalCents: sum(songbwoyRoyaltiesTable.amountCents),
    })
    .from(songbwoyRoyaltiesTable)
    .groupBy(songbwoyRoyaltiesTable.yearMonth)
    .orderBy(songbwoyRoyaltiesTable.yearMonth);

  const statusMap: Record<string, number> = {};
  for (const r of releasesByStatusRows) {
    statusMap[r.status ?? "unknown"] = Number(r.n);
  }

  res.json({
    totalArtists: Number(artistCount?.n ?? 0),
    totalReleases: Number(releaseCount?.n ?? 0),
    releasesByStatus: statusMap,
    pendingReview: statusMap["submitted"] ?? 0,
    liveReleases: statusMap["live"] ?? 0,
    totalRoyaltiesCents: Number(royaltyTotal?.total ?? 0),
    pendingPayouts: Number(pendingPayoutsRow?.n ?? 0),
    activeSubscriptions: Number(activeSubsRow?.n ?? 0),
    openSupportTickets: Number(openTickets?.n ?? 0),
    revenueByMonth: revenueByMonth.map((r) => ({
      yearMonth: r.yearMonth,
      totalCents: Number(r.totalCents ?? 0),
    })),
  });
});

// ── User / artist list ────────────────────────────────────────────────────────
router.get("/songbwoy/admin/users", async (req, res) => {
  const { q, plan, page = "1", limit = "50" } = req.query as Record<string, string>;
  const offset = (Number(page) - 1) * Number(limit);

  let query = db
    .select({
      id: songbwoyArtistsTable.id,
      clerkUserId: songbwoyArtistsTable.clerkUserId,
      artistName: songbwoyArtistsTable.artistName,
      avatarUrl: songbwoyArtistsTable.avatarUrl,
      website: songbwoyArtistsTable.website,
      createdAt: songbwoyArtistsTable.createdAt,
      planCode: songbwoyPlansTable.code,
      planName: songbwoyPlansTable.name,
      subscriptionStatus: songbwoyArtistSubscriptionsTable.status,
    })
    .from(songbwoyArtistsTable)
    .leftJoin(
      songbwoyArtistSubscriptionsTable,
      eq(songbwoyArtistSubscriptionsTable.artistId, songbwoyArtistsTable.id)
    )
    .leftJoin(
      songbwoyPlansTable,
      eq(songbwoyPlansTable.id, songbwoyArtistSubscriptionsTable.planId)
    )
    .orderBy(desc(songbwoyArtistsTable.createdAt))
    .limit(Number(limit))
    .offset(offset)
    .$dynamic();

  if (q) query = query.where(ilike(songbwoyArtistsTable.artistName, `%${q}%`));
  if (plan && plan !== "all") query = query.where(eq(songbwoyPlansTable.code, plan));

  const artists = await query;

  const enriched = await Promise.all(
    artists.map(async (a) => {
      const [relCount] = await db
        .select({ n: count() })
        .from(songbwoyReleasesTable)
        .where(eq(songbwoyReleasesTable.artistId, a.id));
      const [royTotal] = await db
        .select({ total: sum(songbwoyRoyaltiesTable.amountCents) })
        .from(songbwoyRoyaltiesTable)
        .where(eq(songbwoyRoyaltiesTable.artistId, a.id));
      return {
        ...a,
        createdAt: a.createdAt?.toISOString() ?? null,
        releaseCount: Number(relCount?.n ?? 0),
        royaltyBalanceCents: Number(royTotal?.total ?? 0),
      };
    })
  );

  res.json(enriched);
});

// ── User detail ───────────────────────────────────────────────────────────────
router.get("/songbwoy/admin/users/:id", async (req, res) => {
  const artistId = Number(req.params.id);

  const [artist] = await db
    .select()
    .from(songbwoyArtistsTable)
    .where(eq(songbwoyArtistsTable.id, artistId))
    .limit(1);

  if (!artist) return res.status(404).json({ error: "Artist not found" });

  const [subscription] = await db
    .select({
      id: songbwoyArtistSubscriptionsTable.id,
      status: songbwoyArtistSubscriptionsTable.status,
      billingCycle: songbwoyArtistSubscriptionsTable.billingCycle,
      currentPeriodEnd: songbwoyArtistSubscriptionsTable.currentPeriodEnd,
      planCode: songbwoyPlansTable.code,
      planName: songbwoyPlansTable.name,
      priceMonthly: songbwoyPlansTable.priceMonthly,
    })
    .from(songbwoyArtistSubscriptionsTable)
    .leftJoin(songbwoyPlansTable, eq(songbwoyPlansTable.id, songbwoyArtistSubscriptionsTable.planId))
    .where(eq(songbwoyArtistSubscriptionsTable.artistId, artistId))
    .limit(1);

  const releases = await db
    .select()
    .from(songbwoyReleasesTable)
    .where(eq(songbwoyReleasesTable.artistId, artistId))
    .orderBy(desc(songbwoyReleasesTable.createdAt));

  const payouts = await db
    .select()
    .from(songbwoyPayoutsTable)
    .where(eq(songbwoyPayoutsTable.artistId, artistId))
    .orderBy(desc(songbwoyPayoutsTable.createdAt));

  const teamMembers = await db
    .select()
    .from(songbwoyTeamMembersTable)
    .where(eq(songbwoyTeamMembersTable.artistId, artistId));

  const [royTotal] = await db
    .select({ total: sum(songbwoyRoyaltiesTable.amountCents) })
    .from(songbwoyRoyaltiesTable)
    .where(eq(songbwoyRoyaltiesTable.artistId, artistId));

  res.json({
    artist: {
      ...artist,
      createdAt: artist.createdAt?.toISOString() ?? null,
      updatedAt: artist.updatedAt?.toISOString() ?? null,
    },
    subscription: subscription
      ? { ...subscription, currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null }
      : null,
    releases: releases.map((r) => ({
      ...r,
      createdAt: r.createdAt?.toISOString() ?? null,
      updatedAt: r.updatedAt?.toISOString() ?? null,
      scheduledAt: r.scheduledAt?.toISOString() ?? null,
    })),
    payouts: payouts.map((p) => ({
      ...p,
      createdAt: p.createdAt?.toISOString() ?? null,
      completedAt: p.completedAt?.toISOString() ?? null,
    })),
    teamMembers: teamMembers.map((t) => ({ ...t, createdAt: t.createdAt?.toISOString() ?? null })),
    royaltyBalanceCents: Number(royTotal?.total ?? 0),
  });
});

// ── Suspend / activate user ───────────────────────────────────────────────────
router.post("/songbwoy/admin/users/:id/suspend", async (req, res) => {
  const artistId = Number(req.params.id);
  const { reason } = req.body as { reason?: string };
  const [artist] = await db
    .select({ artistName: songbwoyArtistsTable.artistName })
    .from(songbwoyArtistsTable)
    .where(eq(songbwoyArtistsTable.id, artistId))
    .limit(1);
  await logAudit({
    adminRole: getAdminRole(req),
    action: "user.suspend",
    entityType: "artist",
    entityId: artistId,
    entityLabel: artist?.artistName ?? String(artistId),
    reason,
  });
  res.json({ ok: true });
});

router.post("/songbwoy/admin/users/:id/activate", async (req, res) => {
  const artistId = Number(req.params.id);
  const [artist] = await db
    .select({ artistName: songbwoyArtistsTable.artistName })
    .from(songbwoyArtistsTable)
    .where(eq(songbwoyArtistsTable.id, artistId))
    .limit(1);
  await logAudit({
    adminRole: getAdminRole(req),
    action: "user.activate",
    entityType: "artist",
    entityId: artistId,
    entityLabel: artist?.artistName ?? String(artistId),
  });
  res.json({ ok: true });
});

// ── Release list ──────────────────────────────────────────────────────────────
router.get("/songbwoy/admin/releases", async (req, res) => {
  const { status, q } = req.query as Record<string, string>;

  let query = db
    .select({
      id: songbwoyReleasesTable.id,
      title: songbwoyReleasesTable.title,
      genre: songbwoyReleasesTable.genre,
      status: songbwoyReleasesTable.status,
      artworkUrl: songbwoyReleasesTable.artworkUrl,
      isrc: songbwoyReleasesTable.isrc,
      upc: songbwoyReleasesTable.upc,
      explicit: songbwoyReleasesTable.explicit,
      dsps: songbwoyReleasesTable.dsps,
      scheduledAt: songbwoyReleasesTable.scheduledAt,
      createdAt: songbwoyReleasesTable.createdAt,
      artistId: songbwoyArtistsTable.id,
      artistName: songbwoyArtistsTable.artistName,
      artistAvatar: songbwoyArtistsTable.avatarUrl,
    })
    .from(songbwoyReleasesTable)
    .leftJoin(songbwoyArtistsTable, eq(songbwoyArtistsTable.id, songbwoyReleasesTable.artistId))
    .orderBy(desc(songbwoyReleasesTable.createdAt))
    .$dynamic();

  if (status && status !== "all") query = query.where(eq(songbwoyReleasesTable.status, status));
  if (q) query = query.where(ilike(songbwoyReleasesTable.title, `%${q}%`));

  const rows = await query;
  res.json(rows.map((r) => ({
    ...r,
    createdAt: r.createdAt?.toISOString() ?? null,
    scheduledAt: r.scheduledAt?.toISOString() ?? null,
  })));
});

// ── Release detail ────────────────────────────────────────────────────────────
router.get("/songbwoy/admin/releases/:id", async (req, res) => {
  const releaseId = Number(req.params.id);

  const [release] = await db
    .select()
    .from(songbwoyReleasesTable)
    .where(eq(songbwoyReleasesTable.id, releaseId))
    .limit(1);

  if (!release) return res.status(404).json({ error: "Release not found" });

  const [artist] = await db
    .select()
    .from(songbwoyArtistsTable)
    .where(eq(songbwoyArtistsTable.id, release.artistId!))
    .limit(1);

  const splits = await db
    .select()
    .from(songbwoyReleaseSplitsTable)
    .where(eq(songbwoyReleaseSplitsTable.releaseId, releaseId));

  const [fugaRecord] = await db
    .select()
    .from(songbwoyAdminFugaTable)
    .where(eq(songbwoyAdminFugaTable.releaseId, releaseId))
    .limit(1);

  res.json({
    release: {
      ...release,
      createdAt: release.createdAt?.toISOString() ?? null,
      updatedAt: release.updatedAt?.toISOString() ?? null,
      scheduledAt: release.scheduledAt?.toISOString() ?? null,
    },
    artist: artist
      ? { ...artist, createdAt: artist.createdAt?.toISOString() ?? null, updatedAt: artist.updatedAt?.toISOString() ?? null }
      : null,
    splits,
    fuga: fugaRecord
      ? {
          ...fugaRecord,
          submissionDate: fugaRecord.submissionDate?.toISOString() ?? null,
          createdAt: fugaRecord.createdAt?.toISOString() ?? null,
          updatedAt: fugaRecord.updatedAt?.toISOString() ?? null,
        }
      : null,
  });
});

// ── Approve release ───────────────────────────────────────────────────────────
router.post("/songbwoy/admin/releases/:id/approve", async (req, res) => {
  const releaseId = Number(req.params.id);
  const { isrc, upc, checklist } = req.body as {
    isrc?: string;
    upc?: string;
    checklist?: string[];
  };

  const [before] = await db
    .select({ status: songbwoyReleasesTable.status, title: songbwoyReleasesTable.title })
    .from(songbwoyReleasesTable)
    .where(eq(songbwoyReleasesTable.id, releaseId))
    .limit(1);

  await db
    .update(songbwoyReleasesTable)
    .set({ status: "live", ...(isrc ? { isrc } : {}), ...(upc ? { upc } : {}), updatedAt: new Date() })
    .where(eq(songbwoyReleasesTable.id, releaseId));

  await logAudit({
    adminRole: getAdminRole(req),
    action: "release.approve",
    entityType: "release",
    entityId: releaseId,
    entityLabel: before?.title ?? String(releaseId),
    previousValue: { status: before?.status },
    newValue: { status: "live", isrc, upc },
  });

  res.json({ ok: true, status: "live" });
});

// ── Reject release ────────────────────────────────────────────────────────────
router.post("/songbwoy/admin/releases/:id/reject", async (req, res) => {
  const releaseId = Number(req.params.id);
  const { reason, category, internalNote } = req.body as {
    reason?: string;
    category?: string;
    internalNote?: string;
  };

  const [before] = await db
    .select({ status: songbwoyReleasesTable.status, title: songbwoyReleasesTable.title })
    .from(songbwoyReleasesTable)
    .where(eq(songbwoyReleasesTable.id, releaseId))
    .limit(1);

  await db
    .update(songbwoyReleasesTable)
    .set({ status: "rejected", updatedAt: new Date() })
    .where(eq(songbwoyReleasesTable.id, releaseId));

  await logAudit({
    adminRole: getAdminRole(req),
    action: "release.reject",
    entityType: "release",
    entityId: releaseId,
    entityLabel: before?.title ?? String(releaseId),
    previousValue: { status: before?.status },
    newValue: { status: "rejected", category },
    reason: reason ?? internalNote,
  });

  res.json({ ok: true, status: "rejected" });
});

// ── Request correction ────────────────────────────────────────────────────────
router.post("/songbwoy/admin/releases/:id/request-correction", async (req, res) => {
  const releaseId = Number(req.params.id);
  const { reasons, instructions, deadline } = req.body as {
    reasons?: string[];
    instructions?: string;
    deadline?: string;
  };

  const [before] = await db
    .select({ status: songbwoyReleasesTable.status, title: songbwoyReleasesTable.title })
    .from(songbwoyReleasesTable)
    .where(eq(songbwoyReleasesTable.id, releaseId))
    .limit(1);

  await db
    .update(songbwoyReleasesTable)
    .set({ status: "needs_correction", updatedAt: new Date() })
    .where(eq(songbwoyReleasesTable.id, releaseId));

  await logAudit({
    adminRole: getAdminRole(req),
    action: "release.request_correction",
    entityType: "release",
    entityId: releaseId,
    entityLabel: before?.title ?? String(releaseId),
    previousValue: { status: before?.status },
    newValue: { status: "needs_correction", reasons, deadline },
    reason: instructions,
  });

  res.json({ ok: true, status: "needs_correction" });
});

// ── Artist directory ──────────────────────────────────────────────────────────
router.get("/songbwoy/admin/artists", async (_req, res) => {
  const artists = await db
    .select({
      id: songbwoyArtistsTable.id,
      artistName: songbwoyArtistsTable.artistName,
      avatarUrl: songbwoyArtistsTable.avatarUrl,
      spotifyUrl: songbwoyArtistsTable.spotifyUrl,
      appleUrl: songbwoyArtistsTable.appleUrl,
      instagramUrl: songbwoyArtistsTable.instagramUrl,
      createdAt: songbwoyArtistsTable.createdAt,
      planCode: songbwoyPlansTable.code,
      planName: songbwoyPlansTable.name,
    })
    .from(songbwoyArtistsTable)
    .leftJoin(songbwoyArtistSubscriptionsTable, eq(songbwoyArtistSubscriptionsTable.artistId, songbwoyArtistsTable.id))
    .leftJoin(songbwoyPlansTable, eq(songbwoyPlansTable.id, songbwoyArtistSubscriptionsTable.planId))
    .orderBy(songbwoyArtistsTable.artistName);

  const enriched = await Promise.all(
    artists.map(async (a) => {
      const [relCount] = await db.select({ n: count() }).from(songbwoyReleasesTable).where(eq(songbwoyReleasesTable.artistId, a.id));
      const [royTotal] = await db.select({ total: sum(songbwoyRoyaltiesTable.amountCents) }).from(songbwoyRoyaltiesTable).where(eq(songbwoyRoyaltiesTable.artistId, a.id));
      const [streamTotal] = await db.select({ total: sum(songbwoyRoyaltiesTable.streamCount) }).from(songbwoyRoyaltiesTable).where(eq(songbwoyRoyaltiesTable.artistId, a.id));
      return {
        ...a,
        createdAt: a.createdAt?.toISOString() ?? null,
        releaseCount: Number(relCount?.n ?? 0),
        lifetimeRoyaltiesCents: Number(royTotal?.total ?? 0),
        lifetimeStreams: Number(streamTotal?.total ?? 0),
      };
    })
  );

  res.json(enriched);
});

// ── FUGA delivery queue ───────────────────────────────────────────────────────
router.get("/songbwoy/admin/fuga", async (req, res) => {
  const { fugaStatus } = req.query as Record<string, string>;

  const releases = await db
    .select({
      id: songbwoyReleasesTable.id,
      title: songbwoyReleasesTable.title,
      status: songbwoyReleasesTable.status,
      isrc: songbwoyReleasesTable.isrc,
      upc: songbwoyReleasesTable.upc,
      scheduledAt: songbwoyReleasesTable.scheduledAt,
      createdAt: songbwoyReleasesTable.createdAt,
      artistName: songbwoyArtistsTable.artistName,
      fugaId: songbwoyAdminFugaTable.id,
      fugaProductId: songbwoyAdminFugaTable.fugaProductId,
      fugaStatus: songbwoyAdminFugaTable.fugaStatus,
      submissionDate: songbwoyAdminFugaTable.submissionDate,
      assignedOperator: songbwoyAdminFugaTable.assignedOperator,
    })
    .from(songbwoyReleasesTable)
    .leftJoin(songbwoyArtistsTable, eq(songbwoyArtistsTable.id, songbwoyReleasesTable.artistId))
    .leftJoin(songbwoyAdminFugaTable, eq(songbwoyAdminFugaTable.releaseId, songbwoyReleasesTable.id))
    .where(sql`${songbwoyReleasesTable.status} IN ('live', 'submitted', 'scheduled')`)
    .orderBy(desc(songbwoyReleasesTable.createdAt));

  const filtered = fugaStatus && fugaStatus !== "all"
    ? releases.filter((r) => (r.fugaStatus ?? "pending") === fugaStatus)
    : releases;

  res.json(filtered.map((r) => ({
    ...r,
    fugaStatus: r.fugaStatus ?? "pending",
    createdAt: r.createdAt?.toISOString() ?? null,
    scheduledAt: r.scheduledAt?.toISOString() ?? null,
    submissionDate: r.submissionDate?.toISOString() ?? null,
  })));
});

// ── FUGA update ───────────────────────────────────────────────────────────────
router.post("/songbwoy/admin/fuga/:releaseId", async (req, res) => {
  const releaseId = Number(req.params.releaseId);
  const { fugaProductId, fugaStatus, assignedOperator, deliveryNotes, errorMessage } = req.body as {
    fugaProductId?: string;
    fugaStatus?: string;
    assignedOperator?: string;
    deliveryNotes?: string;
    errorMessage?: string;
  };

  const [existing] = await db
    .select()
    .from(songbwoyAdminFugaTable)
    .where(eq(songbwoyAdminFugaTable.releaseId, releaseId))
    .limit(1);

  if (existing) {
    await db
      .update(songbwoyAdminFugaTable)
      .set({
        ...(fugaProductId !== undefined ? { fugaProductId } : {}),
        ...(fugaStatus ? { fugaStatus } : {}),
        ...(assignedOperator !== undefined ? { assignedOperator } : {}),
        ...(deliveryNotes !== undefined ? { deliveryNotes } : {}),
        ...(errorMessage !== undefined ? { errorMessage } : {}),
        ...(fugaStatus === "submitted" ? { submissionDate: new Date() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(songbwoyAdminFugaTable.releaseId, releaseId));
  } else {
    await db.insert(songbwoyAdminFugaTable).values({
      releaseId,
      fugaProductId: fugaProductId ?? null,
      fugaStatus: fugaStatus ?? "pending",
      assignedOperator: assignedOperator ?? null,
      deliveryNotes: deliveryNotes ?? null,
      errorMessage: errorMessage ?? null,
      submissionDate: fugaStatus === "submitted" ? new Date() : null,
    });
  }

  const [release] = await db
    .select({ title: songbwoyReleasesTable.title })
    .from(songbwoyReleasesTable)
    .where(eq(songbwoyReleasesTable.id, releaseId))
    .limit(1);

  await logAudit({
    adminRole: getAdminRole(req),
    action: "fuga.update",
    entityType: "release",
    entityId: releaseId,
    entityLabel: release?.title ?? String(releaseId),
    newValue: { fugaProductId, fugaStatus },
  });

  res.json({ ok: true });
});

// ── Catalogue ─────────────────────────────────────────────────────────────────
router.get("/songbwoy/admin/catalogue", async (req, res) => {
  const { q = "" } = req.query as Record<string, string>;

  const rows = await db
    .select({
      id: songbwoyReleasesTable.id,
      title: songbwoyReleasesTable.title,
      genre: songbwoyReleasesTable.genre,
      status: songbwoyReleasesTable.status,
      isrc: songbwoyReleasesTable.isrc,
      upc: songbwoyReleasesTable.upc,
      language: songbwoyReleasesTable.language,
      explicit: songbwoyReleasesTable.explicit,
      scheduledAt: songbwoyReleasesTable.scheduledAt,
      createdAt: songbwoyReleasesTable.createdAt,
      artistId: songbwoyArtistsTable.id,
      artistName: songbwoyArtistsTable.artistName,
      fugaProductId: songbwoyAdminFugaTable.fugaProductId,
    })
    .from(songbwoyReleasesTable)
    .leftJoin(songbwoyArtistsTable, eq(songbwoyArtistsTable.id, songbwoyReleasesTable.artistId))
    .leftJoin(songbwoyAdminFugaTable, eq(songbwoyAdminFugaTable.releaseId, songbwoyReleasesTable.id))
    .where(
      q
        ? or(
            ilike(songbwoyReleasesTable.title, `%${q}%`),
            ilike(songbwoyArtistsTable.artistName, `%${q}%`),
            ilike(songbwoyReleasesTable.isrc, `%${q}%`),
            ilike(songbwoyReleasesTable.upc, `%${q}%`)
          )
        : undefined
    )
    .orderBy(desc(songbwoyReleasesTable.createdAt))
    .limit(200);

  res.json(rows.map((r) => ({
    ...r,
    createdAt: r.createdAt?.toISOString() ?? null,
    scheduledAt: r.scheduledAt?.toISOString() ?? null,
  })));
});

// ── Support tickets ───────────────────────────────────────────────────────────
const DEMO_TICKETS = [
  {
    ticketNumber: "TKT-00001",
    artistName: "Nova Pulse",
    subject: "My release has been on 'Submitted' status for 3 weeks",
    category: "release_submission",
    priority: "high",
    status: "new",
    assignedTo: null as string | null,
  },
  {
    ticketNumber: "TKT-00002",
    artistName: "Nova Pulse",
    subject: "Royalty payment shows incorrect amount",
    category: "royalties",
    priority: "normal",
    status: "open",
    assignedTo: "Support Admin",
  },
  {
    ticketNumber: "TKT-00003",
    artistName: "Nova Pulse",
    subject: "Unable to update Spotify artist link in profile",
    category: "technical",
    priority: "low",
    status: "awaiting_customer",
    assignedTo: "Support Admin",
  },
  {
    ticketNumber: "TKT-00004",
    artistName: "Nova Pulse",
    subject: "URGENT: Copyright claim received on my original track",
    category: "copyright",
    priority: "urgent",
    status: "escalated",
    assignedTo: "Super Admin",
  },
];

async function seedSupportTickets() {
  const [existing] = await db.select({ n: count() }).from(songbwoyAdminSupportTicketsTable);
  if (Number(existing?.n ?? 0) > 0) return;

  const [artist] = await db
    .select()
    .from(songbwoyArtistsTable)
    .limit(1);

  for (const t of DEMO_TICKETS) {
    const [ticket] = await db
      .insert(songbwoyAdminSupportTicketsTable)
      .values({
        ticketNumber: t.ticketNumber,
        artistId: artist?.id ?? null,
        artistName: t.artistName,
        subject: t.subject,
        category: t.category,
        priority: t.priority,
        status: t.status,
        assignedTo: t.assignedTo,
      })
      .returning();

    // Seed opening message from artist
    if (ticket) {
      await db.insert(songbwoyAdminSupportMessagesTable).values({
        ticketId: ticket.id,
        senderType: "artist",
        senderName: t.artistName,
        body: `Hello, I need help with: ${t.subject}. Please advise.`,
        isInternal: false,
      });

      if (t.status !== "new") {
        await db.insert(songbwoyAdminSupportMessagesTable).values({
          ticketId: ticket.id,
          senderType: "admin",
          senderName: t.assignedTo ?? "Support Team",
          body: "Thank you for reaching out. We have received your ticket and are looking into this for you.",
          isInternal: false,
        });
      }
    }
  }
}

router.get("/songbwoy/admin/support", async (req, res) => {
  await seedSupportTickets();
  const { status, category, q } = req.query as Record<string, string>;

  let query = db
    .select()
    .from(songbwoyAdminSupportTicketsTable)
    .orderBy(
      sql`CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END`,
      desc(songbwoyAdminSupportTicketsTable.updatedAt)
    )
    .$dynamic();

  if (status && status !== "all") query = query.where(eq(songbwoyAdminSupportTicketsTable.status, status));
  if (category && category !== "all") query = query.where(eq(songbwoyAdminSupportTicketsTable.category, category));
  if (q) query = query.where(ilike(songbwoyAdminSupportTicketsTable.subject, `%${q}%`));

  const tickets = await query;

  // Attach message count
  const enriched = await Promise.all(
    tickets.map(async (t) => {
      const [mc] = await db
        .select({ n: count() })
        .from(songbwoyAdminSupportMessagesTable)
        .where(eq(songbwoyAdminSupportMessagesTable.ticketId, t.id));
      return {
        ...t,
        messageCount: Number(mc?.n ?? 0),
        createdAt: t.createdAt?.toISOString() ?? null,
        updatedAt: t.updatedAt?.toISOString() ?? null,
      };
    })
  );

  res.json(enriched);
});

router.get("/songbwoy/admin/support/:id", async (req, res) => {
  const ticketId = Number(req.params.id);

  const [ticket] = await db
    .select()
    .from(songbwoyAdminSupportTicketsTable)
    .where(eq(songbwoyAdminSupportTicketsTable.id, ticketId))
    .limit(1);

  if (!ticket) return res.status(404).json({ error: "Ticket not found" });

  const messages = await db
    .select()
    .from(songbwoyAdminSupportMessagesTable)
    .where(eq(songbwoyAdminSupportMessagesTable.ticketId, ticketId))
    .orderBy(songbwoyAdminSupportMessagesTable.createdAt);

  res.json({
    ticket: { ...ticket, createdAt: ticket.createdAt?.toISOString() ?? null, updatedAt: ticket.updatedAt?.toISOString() ?? null },
    messages: messages.map((m) => ({ ...m, createdAt: m.createdAt?.toISOString() ?? null })),
  });
});

router.post("/songbwoy/admin/support/:id/reply", async (req, res) => {
  const ticketId = Number(req.params.id);
  const { body, isInternal, senderName } = req.body as {
    body: string;
    isInternal?: boolean;
    senderName?: string;
  };

  await db.insert(songbwoyAdminSupportMessagesTable).values({
    ticketId,
    senderType: "admin",
    senderName: senderName ?? "Admin",
    body,
    isInternal: isInternal ?? false,
  });

  await db
    .update(songbwoyAdminSupportTicketsTable)
    .set({
      status: isInternal ? undefined : "open",
      updatedAt: new Date(),
    })
    .where(eq(songbwoyAdminSupportTicketsTable.id, ticketId));

  res.json({ ok: true });
});

router.post("/songbwoy/admin/support/:id/status", async (req, res) => {
  const ticketId = Number(req.params.id);
  const { status, priority, assignedTo } = req.body as {
    status?: string;
    priority?: string;
    assignedTo?: string;
  };

  await db
    .update(songbwoyAdminSupportTicketsTable)
    .set({
      ...(status ? { status } : {}),
      ...(priority ? { priority } : {}),
      ...(assignedTo !== undefined ? { assignedTo } : {}),
      updatedAt: new Date(),
    })
    .where(eq(songbwoyAdminSupportTicketsTable.id, ticketId));

  res.json({ ok: true });
});

// ── Audit log ─────────────────────────────────────────────────────────────────
router.get("/songbwoy/admin/audit", async (req, res) => {
  const { role, action, page = "1", limit = "50" } = req.query as Record<string, string>;
  const offset = (Number(page) - 1) * Number(limit);

  let query = db
    .select()
    .from(songbwoyAdminAuditLogTable)
    .orderBy(desc(songbwoyAdminAuditLogTable.createdAt))
    .limit(Number(limit))
    .offset(offset)
    .$dynamic();

  if (role && role !== "all") query = query.where(eq(songbwoyAdminAuditLogTable.adminRole, role));
  if (action && action !== "all") query = query.where(ilike(songbwoyAdminAuditLogTable.action, `%${action}%`));

  const logs = await query;
  const [total] = await db.select({ n: count() }).from(songbwoyAdminAuditLogTable);

  res.json({
    logs: logs.map((l) => ({ ...l, createdAt: l.createdAt?.toISOString() ?? null })),
    total: Number(total?.n ?? 0),
    page: Number(page),
    pages: Math.ceil(Number(total?.n ?? 0) / Number(limit)),
  });
});

// ── Platform settings ─────────────────────────────────────────────────────────
const DEFAULT_SETTINGS = [
  { key: "platform_name", value: "Songbwoy", label: "Platform Name", category: "general", inputType: "text" },
  { key: "support_email", value: "support@songbwoy.com", label: "Support Email", category: "general", inputType: "text" },
  { key: "default_currency", value: "USD", label: "Default Currency", category: "general", inputType: "text" },
  { key: "min_release_lead_days", value: "7", label: "Minimum Release Lead Time (days)", category: "general", inputType: "number" },
  { key: "default_timezone", value: "UTC", label: "Default Timezone", category: "general", inputType: "text" },
  { key: "supported_audio_formats", value: "WAV, FLAC, MP3", label: "Supported Audio Formats", category: "release", inputType: "text" },
  { key: "max_file_size_mb", value: "500", label: "Max Audio File Size (MB)", category: "release", inputType: "number" },
  { key: "artwork_min_dimension", value: "3000", label: "Min Artwork Dimension (px)", category: "release", inputType: "number" },
  { key: "default_commission_pct", value: "15", label: "Default Commission (%)", category: "financial", inputType: "number" },
  { key: "min_withdrawal_usd", value: "10", label: "Minimum Withdrawal (USD)", category: "financial", inputType: "number" },
  { key: "secondary_approval_threshold_usd", value: "1000", label: "Secondary Approval Threshold (USD)", category: "financial", inputType: "number" },
  { key: "royalty_hold_days", value: "30", label: "Royalty Hold Period (days)", category: "financial", inputType: "number" },
  { key: "fuga_api_endpoint", value: "", label: "FUGA API Endpoint", category: "integration", inputType: "text" },
  { key: "sendgrid_from_email", value: "", label: "SendGrid From Email", category: "integration", inputType: "text" },
  { key: "stripe_publishable_key", value: "", label: "Stripe Publishable Key", category: "integration", inputType: "text" },
];

async function seedSettings() {
  const [existing] = await db.select({ n: count() }).from(songbwoyAdminSettingsTable);
  if (Number(existing?.n ?? 0) > 0) return;
  for (const s of DEFAULT_SETTINGS) {
    await db.insert(songbwoyAdminSettingsTable).values(s).onConflictDoNothing();
  }
}

router.get("/songbwoy/admin/settings", async (_req, res) => {
  await seedSettings();
  const settings = await db
    .select()
    .from(songbwoyAdminSettingsTable)
    .orderBy(songbwoyAdminSettingsTable.category, songbwoyAdminSettingsTable.label);

  const grouped: Record<string, typeof settings> = {};
  for (const s of settings) {
    if (!grouped[s.category]) grouped[s.category] = [];
    grouped[s.category].push({ ...s, updatedAt: s.updatedAt?.toISOString() as unknown as Date });
  }

  res.json(grouped);
});

router.patch("/songbwoy/admin/settings", async (req, res) => {
  const updates = req.body as Record<string, string>;
  for (const [key, value] of Object.entries(updates)) {
    await db
      .update(songbwoyAdminSettingsTable)
      .set({ value, updatedAt: new Date() })
      .where(eq(songbwoyAdminSettingsTable.key, key));
  }
  await logAudit({
    adminRole: getAdminRole(req),
    action: "settings.update",
    entityType: "settings",
    newValue: updates,
  });
  res.json({ ok: true });
});

// ── Notification templates ────────────────────────────────────────────────────
const DEFAULT_TEMPLATES = [
  { code: "welcome_email", name: "Welcome Email", channel: "email", subject: "Welcome to Songbwoy!", body: "Hi {{artist_name}},\n\nWelcome to Songbwoy — your music distribution partner.\n\nGet started by creating your first release.\n\nThe Songbwoy Team" },
  { code: "email_verification", name: "Email Verification", channel: "email", subject: "Verify your Songbwoy email address", body: "Hi {{artist_name}},\n\nPlease verify your email by clicking the link below:\n\n{{verification_link}}\n\nThis link expires in 24 hours." },
  { code: "release_submitted", name: "Release Submitted", channel: "email", subject: "Your release has been received — {{release_title}}", body: "Hi {{artist_name}},\n\nWe've received your release '{{release_title}}' and it is now in our review queue.\n\nWe'll notify you once the review is complete." },
  { code: "corrections_requested", name: "Corrections Requested", channel: "email", subject: "Action required: Corrections needed for {{release_title}}", body: "Hi {{artist_name}},\n\nYour release '{{release_title}}' requires the following corrections before it can be approved:\n\n{{correction_reasons}}\n\n{{instructions}}\n\nPlease resubmit by {{deadline}}." },
  { code: "release_approved", name: "Release Approved", channel: "email", subject: "Great news! Your release has been approved — {{release_title}}", body: "Hi {{artist_name}},\n\nYour release '{{release_title}}' has been approved and is now being prepared for distribution.\n\nISRC: {{isrc}}\nUPC: {{upc}}" },
  { code: "release_rejected", name: "Release Rejected", channel: "email", subject: "Release not approved — {{release_title}}", body: "Hi {{artist_name}},\n\nUnfortunately, your release '{{release_title}}' could not be approved.\n\nReason: {{reason}}\n\nIf you have questions, please contact support." },
  { code: "submitted_to_fuga", name: "Submitted to FUGA", channel: "email", subject: "Your release is being delivered — {{release_title}}", body: "Hi {{artist_name}},\n\nYour release '{{release_title}}' has been submitted to our distribution network and is being delivered to digital stores." },
  { code: "release_delivered", name: "Release Delivered", channel: "email", subject: "Your release has been delivered to DSPs — {{release_title}}", body: "Hi {{artist_name}},\n\nYour release '{{release_title}}' has been successfully delivered to all selected platforms. It should be live within 24-72 hours." },
  { code: "release_live", name: "Release Live", channel: "email", subject: "Your release is now live! — {{release_title}}", body: "Hi {{artist_name}},\n\nExciting news! '{{release_title}}' is now live on digital platforms.\n\nStart promoting to your fans!" },
  { code: "delivery_failed", name: "Delivery Failed", channel: "email", subject: "Delivery issue — {{release_title}}", body: "Hi {{artist_name}},\n\nThere was an issue delivering '{{release_title}}' to {{platform}}. Our team is investigating and will update you shortly." },
  { code: "royalty_statement_posted", name: "Royalty Statement Posted", channel: "email", subject: "Your {{period}} royalty statement is ready", body: "Hi {{artist_name}},\n\nYour royalty statement for {{period}} is now available in your Songbwoy dashboard.\n\nTotal earnings: {{amount}}" },
  { code: "withdrawal_requested", name: "Withdrawal Requested", channel: "email", subject: "Withdrawal request received — {{amount}}", body: "Hi {{artist_name}},\n\nWe've received your withdrawal request for {{amount}}. It is currently under review and will be processed within 3-5 business days." },
  { code: "withdrawal_approved", name: "Withdrawal Approved", channel: "email", subject: "Your withdrawal has been approved — {{amount}}", body: "Hi {{artist_name}},\n\nYour withdrawal of {{amount}} has been approved and payment is being processed." },
  { code: "payment_sent", name: "Payment Sent", channel: "email", subject: "Payment sent — {{amount}}", body: "Hi {{artist_name}},\n\nYour payment of {{amount}} has been sent to your {{payment_method}} account. Please allow 1-3 business days for it to arrive." },
  { code: "verification_required", name: "Verification Required", channel: "email", subject: "Action required: Account verification needed", body: "Hi {{artist_name}},\n\nTo continue using Songbwoy's payment services, we need to verify your identity.\n\nPlease submit the required documents in your account settings." },
  { code: "subscription_renewal", name: "Subscription Renewal", channel: "email", subject: "Your Songbwoy {{plan}} plan renews soon", body: "Hi {{artist_name}},\n\nYour {{plan}} subscription renews on {{renewal_date}} for {{amount}}.\n\nTo manage your subscription, visit your account settings." },
  { code: "failed_subscription_payment", name: "Failed Subscription Payment", channel: "email", subject: "Payment failed — action required", body: "Hi {{artist_name}},\n\nWe were unable to charge your payment method for your Songbwoy {{plan}} subscription.\n\nPlease update your payment details to avoid service interruption." },
  { code: "copyright_complaint", name: "Copyright Complaint", channel: "email", subject: "Copyright notice received for your release", body: "Hi {{artist_name}},\n\nWe have received a copyright complaint regarding your release '{{release_title}}'.\n\nPlease respond within 14 days with proof of ownership or a valid licence." },
  { code: "account_suspended", name: "Account Suspended", channel: "email", subject: "Your Songbwoy account has been suspended", body: "Hi {{artist_name}},\n\nYour Songbwoy account has been suspended.\n\nReason: {{reason}}\n\nTo appeal this decision, please contact support@songbwoy.com." },
];

async function seedNotificationTemplates() {
  const [existing] = await db.select({ n: count() }).from(songbwoyAdminNotificationTemplatesTable);
  if (Number(existing?.n ?? 0) > 0) return;
  for (const t of DEFAULT_TEMPLATES) {
    await db.insert(songbwoyAdminNotificationTemplatesTable).values(t).onConflictDoNothing();
  }
}

router.get("/songbwoy/admin/notification-templates", async (_req, res) => {
  await seedNotificationTemplates();
  const templates = await db
    .select()
    .from(songbwoyAdminNotificationTemplatesTable)
    .orderBy(songbwoyAdminNotificationTemplatesTable.name);

  res.json(templates.map((t) => ({ ...t, updatedAt: t.updatedAt?.toISOString() ?? null })));
});

router.patch("/songbwoy/admin/notification-templates/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { subject, body, isActive } = req.body as {
    subject?: string;
    body?: string;
    isActive?: boolean;
  };

  await db
    .update(songbwoyAdminNotificationTemplatesTable)
    .set({
      ...(subject !== undefined ? { subject } : {}),
      ...(body !== undefined ? { body } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(songbwoyAdminNotificationTemplatesTable.id, id));

  await logAudit({
    adminRole: getAdminRole(req),
    action: "notification_template.update",
    entityType: "notification_template",
    entityId: id,
    newValue: { subject, isActive },
  });

  res.json({ ok: true });
});

export default router;
