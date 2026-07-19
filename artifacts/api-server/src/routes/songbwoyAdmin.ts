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
} from "@workspace/db";
import { eq, desc, count, sum, like, or, and, sql } from "drizzle-orm";

const router = Router();

// ── All admin routes prefixed /songbwoy/admin ────────────────────────────────
// In demo mode there's no real admin auth — any request is accepted.
// In production, validate an admin JWT / Clerk session here.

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

  if (q) {
    query = query.where(like(songbwoyArtistsTable.artistName, `%${q}%`));
  }
  if (plan && plan !== "all") {
    query = query.where(eq(songbwoyPlansTable.code, plan));
  }

  const artists = await query;

  // Enrich each artist with release count + royalty balance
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

// ── User detail ────────────────────────────────────────────────────────────────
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
    .leftJoin(
      songbwoyPlansTable,
      eq(songbwoyPlansTable.id, songbwoyArtistSubscriptionsTable.planId)
    )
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
      ? {
          ...subscription,
          currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
        }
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
    teamMembers: teamMembers.map((t) => ({
      ...t,
      createdAt: t.createdAt?.toISOString() ?? null,
    })),
    royaltyBalanceCents: Number(royTotal?.total ?? 0),
  });
});

// ── Suspend user (demo — logs only) ──────────────────────────────────────────
router.post("/songbwoy/admin/users/:id/suspend", async (req, res) => {
  const artistId = Number(req.params.id);
  const { reason } = req.body as { reason?: string };
  console.log(`[admin] Suspend artist ${artistId}: ${reason ?? "(no reason)"}`);
  // In production: update artist.status = 'suspended', log audit event
  res.json({ ok: true });
});

// ── Activate user (demo) ─────────────────────────────────────────────────────
router.post("/songbwoy/admin/users/:id/activate", async (req, res) => {
  const artistId = Number(req.params.id);
  console.log(`[admin] Activate artist ${artistId}`);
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
    .leftJoin(
      songbwoyArtistsTable,
      eq(songbwoyArtistsTable.id, songbwoyReleasesTable.artistId)
    )
    .orderBy(desc(songbwoyReleasesTable.createdAt))
    .$dynamic();

  if (status && status !== "all") {
    query = query.where(eq(songbwoyReleasesTable.status, status));
  }
  if (q) {
    query = query.where(like(songbwoyReleasesTable.title, `%${q}%`));
  }

  const rows = await query;
  res.json(
    rows.map((r) => ({
      ...r,
      createdAt: r.createdAt?.toISOString() ?? null,
      scheduledAt: r.scheduledAt?.toISOString() ?? null,
    }))
  );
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

  res.json({
    release: {
      ...release,
      createdAt: release.createdAt?.toISOString() ?? null,
      updatedAt: release.updatedAt?.toISOString() ?? null,
      scheduledAt: release.scheduledAt?.toISOString() ?? null,
    },
    artist: artist
      ? {
          ...artist,
          createdAt: artist.createdAt?.toISOString() ?? null,
          updatedAt: artist.updatedAt?.toISOString() ?? null,
        }
      : null,
    splits,
  });
});

// ── Approve release ───────────────────────────────────────────────────────────
router.post("/songbwoy/admin/releases/:id/approve", async (req, res) => {
  const releaseId = Number(req.params.id);
  const { isrc, upc } = req.body as { isrc?: string; upc?: string };

  await db
    .update(songbwoyReleasesTable)
    .set({
      status: "live",
      ...(isrc ? { isrc } : {}),
      ...(upc ? { upc } : {}),
      updatedAt: new Date(),
    })
    .where(eq(songbwoyReleasesTable.id, releaseId));

  console.log(`[admin] Approved release ${releaseId}`);
  res.json({ ok: true, status: "live" });
});

// ── Reject release ────────────────────────────────────────────────────────────
router.post("/songbwoy/admin/releases/:id/reject", async (req, res) => {
  const releaseId = Number(req.params.id);
  const { reason } = req.body as { reason?: string };

  await db
    .update(songbwoyReleasesTable)
    .set({ status: "rejected", updatedAt: new Date() })
    .where(eq(songbwoyReleasesTable.id, releaseId));

  console.log(`[admin] Rejected release ${releaseId}: ${reason ?? "(no reason)"}`);
  res.json({ ok: true, status: "rejected" });
});

// ── Request correction ────────────────────────────────────────────────────────
router.post("/songbwoy/admin/releases/:id/request-correction", async (req, res) => {
  const releaseId = Number(req.params.id);
  const { reason } = req.body as { reason?: string };

  await db
    .update(songbwoyReleasesTable)
    .set({ status: "needs_correction", updatedAt: new Date() })
    .where(eq(songbwoyReleasesTable.id, releaseId));

  console.log(`[admin] Requested correction for release ${releaseId}: ${reason ?? "(no reason)"}`);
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
    .leftJoin(
      songbwoyArtistSubscriptionsTable,
      eq(songbwoyArtistSubscriptionsTable.artistId, songbwoyArtistsTable.id)
    )
    .leftJoin(
      songbwoyPlansTable,
      eq(songbwoyPlansTable.id, songbwoyArtistSubscriptionsTable.planId)
    )
    .orderBy(songbwoyArtistsTable.artistName);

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
      const [streamTotal] = await db
        .select({ total: sum(songbwoyRoyaltiesTable.streamCount) })
        .from(songbwoyRoyaltiesTable)
        .where(eq(songbwoyRoyaltiesTable.artistId, a.id));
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

export default router;
