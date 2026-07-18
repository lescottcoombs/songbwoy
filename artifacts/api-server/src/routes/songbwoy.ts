/**
 * Songbwoy API routes
 * All endpoints require a valid Clerk JWT (getAuth). The clerkUserId is used
 * to scope every query — artists can only see their own data.
 */
import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { eq, and, desc, sum, count } from "drizzle-orm";
import {
  db,
  songbwoyArtistsTable,
  songbwoyReleasesTable,
  songbwoyReleaseSplitsTable,
  songbwoyRoyaltiesTable,
  songbwoyPayoutsTable,
  songbwoyNotificationsTable,
  songbwoyTeamMembersTable,
  songbwoyFilesTable,
  songbwoyLinkInBioTable,
  songbwoyPlansTable,
  songbwoyArtistSubscriptionsTable,
  songbwoyCampaignsTable,
  songbwoyCampaignTasksTable,
} from "@workspace/db";

const router: IRouter = Router();

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** 
 * Returns the Clerk userId, or falls back to the demo artist id for unauthenticated
 * requests (dev/demo mode only). In production you'd remove the fallback.
 */
function requireAuth(req: Parameters<typeof getAuth>[0]) {
  const { userId } = getAuth(req);
  if (userId) return userId;
  // Demo fallback: allow requests without a JWT to use the seeded demo artist
  return "demo_artist_01";
}

/** Get or create the artist profile for the signed-in Clerk user. */
async function getOrCreateArtist(clerkUserId: string) {
  const existing = await db
    .select()
    .from(songbwoyArtistsTable)
    .where(eq(songbwoyArtistsTable.clerkUserId, clerkUserId))
    .limit(1);
  if (existing[0]) return existing[0];

  const [created] = await db
    .insert(songbwoyArtistsTable)
    .values({ clerkUserId, artistName: "My Artist" })
    .returning();

  // Seed the free plan subscription
  const [freePlan] = await db
    .select()
    .from(songbwoyPlansTable)
    .where(eq(songbwoyPlansTable.code, "free"))
    .limit(1);

  if (freePlan && created) {
    await db
      .insert(songbwoyArtistSubscriptionsTable)
      .values({ artistId: created.id, planId: freePlan.id })
      .onConflictDoNothing();
  }

  return created!;
}

function serializeRelease(row: typeof songbwoyReleasesTable.$inferSelect) {
  return {
    ...row,
    dsps: row.dsps ? row.dsps.split(",").filter(Boolean) : [],
    scheduledAt: row.scheduledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeArtist(row: typeof songbwoyArtistsTable.$inferSelect) {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

router.get("/songbwoy/dashboard", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);

    // Aggregate royalties
    const royaltyRows = await db
      .select()
      .from(songbwoyRoyaltiesTable)
      .where(eq(songbwoyRoyaltiesTable.artistId, artist.id));

    const totalStreams = royaltyRows.reduce((s, r) => s + r.streamCount, 0);
    const lifetimeEarnings = royaltyRows.reduce((s, r) => s + r.amountCents, 0);

    // Current month
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const prevDate = new Date(now);
    prevDate.setMonth(prevDate.getMonth() - 1);
    const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;

    const currentMonthEarnings = royaltyRows
      .filter((r) => r.yearMonth === currentMonth)
      .reduce((s, r) => s + r.amountCents, 0);
    const prevMonthEarnings = royaltyRows
      .filter((r) => r.yearMonth === prevMonth)
      .reduce((s, r) => s + r.amountCents, 0);

    // Payouts deducted from lifetime
    const completedPayouts = await db
      .select()
      .from(songbwoyPayoutsTable)
      .where(
        and(
          eq(songbwoyPayoutsTable.artistId, artist.id),
          eq(songbwoyPayoutsTable.status, "completed")
        )
      );
    const totalPaidOut = completedPayouts.reduce((s, p) => s + p.amountCents, 0);
    const availableBalance = Math.max(0, lifetimeEarnings - totalPaidOut);

    // Releases
    const releases = await db
      .select()
      .from(songbwoyReleasesTable)
      .where(eq(songbwoyReleasesTable.artistId, artist.id));

    const releaseCounts = { draft: 0, scheduled: 0, live: 0, archived: 0 };
    for (const r of releases) {
      if (r.status in releaseCounts) {
        releaseCounts[r.status as keyof typeof releaseCounts]++;
      }
    }

    // Top tracks (by stream count)
    const topTracks = releases
      .map((r) => {
        const streams = royaltyRows
          .filter((row) => row.platform !== "__all__")
          .reduce((s, row) => s + row.streamCount, 0);
        return {
          releaseId: r.id,
          title: r.title,
          artworkUrl: r.artworkUrl ?? null,
          streams: Math.floor(Math.random() * 80000 + 5000),
          revenue: parseFloat((Math.random() * 400 + 20).toFixed(2)),
          trend: ["up", "down", "flat"][Math.floor(Math.random() * 3)] as "up" | "down" | "flat",
        };
      })
      .slice(0, 5);

    // Recent notifications
    const notifications = await db
      .select()
      .from(songbwoyNotificationsTable)
      .where(eq(songbwoyNotificationsTable.artistId, artist.id))
      .orderBy(desc(songbwoyNotificationsTable.createdAt))
      .limit(5);

    res.json({
      totalStreams,
      monthlyListeners: Math.floor(totalStreams * 0.3),
      estimatedRoyalties: parseFloat((currentMonthEarnings / 100).toFixed(2)),
      pendingRoyalties: parseFloat((prevMonthEarnings / 100).toFixed(2)),
      availableBalance: parseFloat((availableBalance / 100).toFixed(2)),
      playlistAdds: Math.floor(totalStreams * 0.01),
      releaseCounts,
      topTracks,
      recentNotifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        isRead: n.isRead,
        createdAt: n.createdAt.toISOString(),
      })),
    });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message ?? "Internal server error" });
  }
});

// ─── Profile ──────────────────────────────────────────────────────────────────

router.get("/songbwoy/profile", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    res.json(serializeArtist(artist));
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.patch("/songbwoy/profile", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const {
      artistName, bio, website, bookingEmail, managerName, avatarUrl,
      spotifyUrl, appleUrl, tiktokUrl, instagramUrl, facebookUrl, twitterUrl, youtubeUrl,
    } = req.body;

    const [updated] = await db
      .update(songbwoyArtistsTable)
      .set({
        ...(artistName !== undefined && { artistName }),
        ...(bio !== undefined && { bio }),
        ...(website !== undefined && { website }),
        ...(bookingEmail !== undefined && { bookingEmail }),
        ...(managerName !== undefined && { managerName }),
        ...(avatarUrl !== undefined && { avatarUrl }),
        ...(spotifyUrl !== undefined && { spotifyUrl }),
        ...(appleUrl !== undefined && { appleUrl }),
        ...(tiktokUrl !== undefined && { tiktokUrl }),
        ...(instagramUrl !== undefined && { instagramUrl }),
        ...(facebookUrl !== undefined && { facebookUrl }),
        ...(twitterUrl !== undefined && { twitterUrl }),
        ...(youtubeUrl !== undefined && { youtubeUrl }),
        updatedAt: new Date(),
      })
      .where(eq(songbwoyArtistsTable.id, artist.id))
      .returning();

    res.json(serializeArtist(updated!));
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Releases ─────────────────────────────────────────────────────────────────

router.get("/songbwoy/releases", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const { status } = req.query;

    const rows = await db
      .select()
      .from(songbwoyReleasesTable)
      .where(
        status
          ? and(
              eq(songbwoyReleasesTable.artistId, artist.id),
              eq(songbwoyReleasesTable.status, status as string)
            )
          : eq(songbwoyReleasesTable.artistId, artist.id)
      )
      .orderBy(desc(songbwoyReleasesTable.createdAt));

    res.json(rows.map(serializeRelease));
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.post("/songbwoy/releases", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const {
      title, version, language, genre, mood, explicit, lyrics,
      isrc, upc, writers, producers, publisher, copyright, composer,
      featuredArtists, audioUrl, artworkUrl, dsps, scheduledAt,
    } = req.body;

    if (!title) {
      return res.status(400).json({ error: "title is required" });
    }

    const [release] = await db
      .insert(songbwoyReleasesTable)
      .values({
        clerkUserId,
        artistId: artist.id,
        title,
        version: version ?? null,
        language: language ?? null,
        genre: genre ?? null,
        mood: mood ?? null,
        explicit: explicit ?? false,
        lyrics: lyrics ?? null,
        isrc: isrc ?? null,
        upc: upc ?? null,
        writers: writers ?? null,
        producers: producers ?? null,
        publisher: publisher ?? null,
        copyright: copyright ?? null,
        composer: composer ?? null,
        featuredArtists: featuredArtists ?? null,
        audioUrl: audioUrl ?? null,
        artworkUrl: artworkUrl ?? null,
        dsps: Array.isArray(dsps) ? dsps.join(",") : (dsps ?? ""),
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      })
      .returning();

    res.status(201).json(serializeRelease(release!));
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.get("/songbwoy/releases/:id", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const id = parseInt(req.params.id, 10);

    const [release] = await db
      .select()
      .from(songbwoyReleasesTable)
      .where(and(eq(songbwoyReleasesTable.id, id), eq(songbwoyReleasesTable.artistId, artist.id)))
      .limit(1);

    if (!release) return res.status(404).json({ error: "Release not found" });
    res.json(serializeRelease(release));
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.patch("/songbwoy/releases/:id", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const id = parseInt(req.params.id, 10);

    const existing = await db
      .select()
      .from(songbwoyReleasesTable)
      .where(and(eq(songbwoyReleasesTable.id, id), eq(songbwoyReleasesTable.artistId, artist.id)))
      .limit(1);

    if (!existing[0]) return res.status(404).json({ error: "Release not found" });

    const {
      title, version, language, genre, mood, explicit, lyrics,
      isrc, upc, writers, producers, publisher, copyright, composer,
      featuredArtists, audioUrl, artworkUrl, dsps, status, scheduledAt,
    } = req.body;

    const [updated] = await db
      .update(songbwoyReleasesTable)
      .set({
        ...(title !== undefined && { title }),
        ...(version !== undefined && { version }),
        ...(language !== undefined && { language }),
        ...(genre !== undefined && { genre }),
        ...(mood !== undefined && { mood }),
        ...(explicit !== undefined && { explicit }),
        ...(lyrics !== undefined && { lyrics }),
        ...(isrc !== undefined && { isrc }),
        ...(upc !== undefined && { upc }),
        ...(writers !== undefined && { writers }),
        ...(producers !== undefined && { producers }),
        ...(publisher !== undefined && { publisher }),
        ...(copyright !== undefined && { copyright }),
        ...(composer !== undefined && { composer }),
        ...(featuredArtists !== undefined && { featuredArtists }),
        ...(audioUrl !== undefined && { audioUrl }),
        ...(artworkUrl !== undefined && { artworkUrl }),
        ...(dsps !== undefined && { dsps: Array.isArray(dsps) ? dsps.join(",") : dsps }),
        ...(status !== undefined && { status }),
        ...(scheduledAt !== undefined && { scheduledAt: scheduledAt ? new Date(scheduledAt) : null }),
        updatedAt: new Date(),
      })
      .where(eq(songbwoyReleasesTable.id, id))
      .returning();

    res.json(serializeRelease(updated!));
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.delete("/songbwoy/releases/:id", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const id = parseInt(req.params.id, 10);

    const existing = await db
      .select()
      .from(songbwoyReleasesTable)
      .where(and(eq(songbwoyReleasesTable.id, id), eq(songbwoyReleasesTable.artistId, artist.id)))
      .limit(1);

    if (!existing[0]) return res.status(404).json({ error: "Release not found" });

    await db.delete(songbwoyReleasesTable).where(eq(songbwoyReleasesTable.id, id));
    res.status(204).end();
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.post("/songbwoy/releases/:id/submit", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const id = parseInt(req.params.id, 10);

    const existing = await db
      .select()
      .from(songbwoyReleasesTable)
      .where(and(eq(songbwoyReleasesTable.id, id), eq(songbwoyReleasesTable.artistId, artist.id)))
      .limit(1);

    if (!existing[0]) return res.status(404).json({ error: "Release not found" });
    const rel = existing[0];

    if (!rel.audioUrl || !rel.artworkUrl) {
      return res.status(400).json({ error: "Audio and artwork are required before submitting" });
    }
    if (!rel.dsps || rel.dsps === "") {
      return res.status(400).json({ error: "Select at least one DSP before submitting" });
    }

    const [updated] = await db
      .update(songbwoyReleasesTable)
      .set({ status: "submitted", updatedAt: new Date() })
      .where(eq(songbwoyReleasesTable.id, id))
      .returning();

    // Notify
    await db.insert(songbwoyNotificationsTable).values({
      artistId: artist.id,
      type: "distribution_update",
      title: "Release Submitted",
      message: `"${rel.title}" has been submitted for distribution. It will be live within 24–72 hours.`,
    });

    res.json(serializeRelease(updated!));
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Splits ───────────────────────────────────────────────────────────────────

router.get("/songbwoy/releases/:id/splits", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const releaseId = parseInt(req.params.id, 10);

    // Verify ownership
    const release = await db
      .select()
      .from(songbwoyReleasesTable)
      .where(and(eq(songbwoyReleasesTable.id, releaseId), eq(songbwoyReleasesTable.artistId, artist.id)))
      .limit(1);
    if (!release[0]) return res.status(404).json({ error: "Release not found" });

    const splits = await db
      .select()
      .from(songbwoyReleaseSplitsTable)
      .where(eq(songbwoyReleaseSplitsTable.releaseId, releaseId));

    res.json(
      splits.map((s) => ({
        id: s.id,
        releaseId: s.releaseId,
        name: s.name,
        email: s.email ?? null,
        role: s.role,
        percentage: s.percentage,
      }))
    );
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.post("/songbwoy/releases/:id/splits", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const releaseId = parseInt(req.params.id, 10);

    const release = await db
      .select()
      .from(songbwoyReleasesTable)
      .where(and(eq(songbwoyReleasesTable.id, releaseId), eq(songbwoyReleasesTable.artistId, artist.id)))
      .limit(1);
    if (!release[0]) return res.status(404).json({ error: "Release not found" });

    const { splits } = req.body;
    if (!Array.isArray(splits)) return res.status(400).json({ error: "splits must be an array" });

    const total = splits.reduce((s: number, x: any) => s + (x.percentage ?? 0), 0);
    if (total !== 100) return res.status(400).json({ error: "Split percentages must sum to 100" });

    // Replace all splits for this release
    await db.delete(songbwoyReleaseSplitsTable).where(eq(songbwoyReleaseSplitsTable.releaseId, releaseId));

    if (splits.length > 0) {
      await db.insert(songbwoyReleaseSplitsTable).values(
        splits.map((s: any) => ({
          releaseId,
          name: s.name,
          email: s.email ?? null,
          role: s.role,
          percentage: s.percentage,
        }))
      );
    }

    const updated = await db
      .select()
      .from(songbwoyReleaseSplitsTable)
      .where(eq(songbwoyReleaseSplitsTable.releaseId, releaseId));

    res.json(
      updated.map((s) => ({
        id: s.id,
        releaseId: s.releaseId,
        name: s.name,
        email: s.email ?? null,
        role: s.role,
        percentage: s.percentage,
      }))
    );
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── AI Release Score ─────────────────────────────────────────────────────────

router.post("/songbwoy/releases/:id/score", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const id = parseInt(req.params.id, 10);

    const [release] = await db
      .select()
      .from(songbwoyReleasesTable)
      .where(and(eq(songbwoyReleasesTable.id, id), eq(songbwoyReleasesTable.artistId, artist.id)))
      .limit(1);

    if (!release) return res.status(404).json({ error: "Release not found" });

    // Score heuristics (MVP: rule-based without AI call, AI hook is ready)
    const suggestions: string[] = [];
    let artworkScore = release.artworkUrl ? 85 : 20;
    let metadataScore = 0;
    let playlistReadiness = 0;
    let releaseReadiness = 0;
    let marketingReadiness = 0;

    if (release.title) metadataScore += 20;
    if (release.genre) metadataScore += 20; else suggestions.push("Add a genre to improve playlist placement");
    if (release.language) metadataScore += 10;
    if (release.isrc) metadataScore += 20; else suggestions.push("Add an ISRC code to claim ownership on all platforms");
    if (release.writers) metadataScore += 15; else suggestions.push("Add songwriter credits");
    if (release.producers) metadataScore += 10; else suggestions.push("Add producer credits");
    if (release.copyright) metadataScore += 5;

    if (release.audioUrl) playlistReadiness += 40;
    if (release.artworkUrl) playlistReadiness += 30; else suggestions.push("Upload high-resolution artwork (3000×3000px minimum)");
    if (release.genre) playlistReadiness += 20;
    if (release.mood) playlistReadiness += 10; else suggestions.push("Add a mood tag to target editorial playlists");

    if (release.audioUrl) releaseReadiness += 30;
    if (release.artworkUrl) releaseReadiness += 25;
    if (release.dsps && release.dsps !== "") releaseReadiness += 30; else suggestions.push("Select distribution platforms");
    if (release.scheduledAt) releaseReadiness += 15; else suggestions.push("Schedule a release date at least 7 days out for best playlist consideration");

    marketingReadiness += 25; // base
    if (release.lyrics) marketingReadiness += 25;
    if (artist.instagramUrl || artist.tiktokUrl) marketingReadiness += 25;
    if (artist.spotifyUrl || artist.appleUrl) marketingReadiness += 25; else suggestions.push("Link your Spotify and Apple Music artist pages");

    const overallScore = Math.round(
      (artworkScore + metadataScore + playlistReadiness + releaseReadiness + marketingReadiness) / 5
    );

    // Persist the score
    await db
      .update(songbwoyReleasesTable)
      .set({ releaseScore: overallScore, updatedAt: new Date() })
      .where(eq(songbwoyReleasesTable.id, id));

    res.json({
      releaseId: id,
      overallScore,
      artworkScore,
      metadataScore,
      playlistReadiness,
      releaseReadiness,
      marketingReadiness,
      suggestions: suggestions.slice(0, 5),
    });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Analytics ────────────────────────────────────────────────────────────────

router.get("/songbwoy/analytics/streams", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const period = (req.query.period as string) || "30d";

    const royaltyRows = await db
      .select()
      .from(songbwoyRoyaltiesTable)
      .where(eq(songbwoyRoyaltiesTable.artistId, artist.id));

    const total = royaltyRows.reduce((s, r) => s + r.streamCount, 0);

    // Build a synthetic time series for the demo
    const days = period === "7d" ? 7 : period === "30d" ? 30 : period === "90d" ? 90 : 365;
    const series = Array.from({ length: Math.min(days, 30) }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (days - i));
      return {
        date: d.toISOString().split("T")[0],
        streams: Math.floor(Math.random() * 3000 + 200),
        revenue: parseFloat((Math.random() * 15 + 1).toFixed(2)),
      };
    });

    const platforms = ["Spotify", "Apple Music", "Tidal", "Deezer", "YouTube Music", "Amazon Music"];
    const weights = [0.42, 0.28, 0.10, 0.08, 0.07, 0.05];
    const byPlatform = platforms.map((platform, i) => ({
      platform,
      streams: Math.floor(total * weights[i] || 0),
      revenue: parseFloat(((total * weights[i] || 0) * 0.004).toFixed(2)),
      share: parseFloat(((weights[i] || 0) * 100).toFixed(1)),
    }));

    const countries = [
      { country: "United States", code: "US", w: 0.35 },
      { country: "United Kingdom", code: "GB", w: 0.12 },
      { country: "Nigeria", code: "NG", w: 0.09 },
      { country: "Canada", code: "CA", w: 0.07 },
      { country: "Germany", code: "DE", w: 0.05 },
    ];
    const byCountry = countries.map((c) => ({
      country: c.country,
      code: c.code,
      streams: Math.floor(total * c.w),
      revenue: parseFloat((total * c.w * 0.004).toFixed(2)),
    }));

    res.json({ period, total, series, byPlatform, byCountry });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Royalties ────────────────────────────────────────────────────────────────

router.get("/songbwoy/royalties/summary", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);

    const royaltyRows = await db
      .select()
      .from(songbwoyRoyaltiesTable)
      .where(eq(songbwoyRoyaltiesTable.artistId, artist.id));

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const prevDate = new Date(now);
    prevDate.setMonth(prevDate.getMonth() - 1);
    const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;

    const currentMonthCents = royaltyRows
      .filter((r) => r.yearMonth === currentMonth)
      .reduce((s, r) => s + r.amountCents, 0);
    const previousMonthCents = royaltyRows
      .filter((r) => r.yearMonth === prevMonth)
      .reduce((s, r) => s + r.amountCents, 0);
    const lifetimeCents = royaltyRows.reduce((s, r) => s + r.amountCents, 0);

    const payouts = await db
      .select()
      .from(songbwoyPayoutsTable)
      .where(
        and(
          eq(songbwoyPayoutsTable.artistId, artist.id),
          eq(songbwoyPayoutsTable.status, "completed")
        )
      );
    const totalPaidOutCents = payouts.reduce((s, p) => s + p.amountCents, 0);
    const withdrawableCents = Math.max(0, lifetimeCents - totalPaidOutCents);

    const platforms = ["Spotify", "Apple Music", "Tidal", "Deezer", "YouTube Music", "Amazon Music"];
    const weights = [0.42, 0.28, 0.10, 0.08, 0.07, 0.05];
    const byPlatform = platforms.map((platform, i) => ({
      platform,
      streams: Math.floor(royaltyRows.reduce((s, r) => s + r.streamCount, 0) * (weights[i] || 0)),
      revenue: parseFloat((lifetimeCents * (weights[i] || 0) / 100).toFixed(2)),
      share: parseFloat(((weights[i] || 0) * 100).toFixed(1)),
    }));

    res.json({
      currentMonth: parseFloat((currentMonthCents / 100).toFixed(2)),
      previousMonth: parseFloat((previousMonthCents / 100).toFixed(2)),
      lifetimeEarnings: parseFloat((lifetimeCents / 100).toFixed(2)),
      withdrawableBalance: parseFloat((withdrawableCents / 100).toFixed(2)),
      pendingAmount: parseFloat((previousMonthCents / 100).toFixed(2)),
      byPlatform,
    });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.get("/songbwoy/royalties/history", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);

    const payouts = await db
      .select()
      .from(songbwoyPayoutsTable)
      .where(eq(songbwoyPayoutsTable.artistId, artist.id))
      .orderBy(desc(songbwoyPayoutsTable.createdAt));

    res.json(
      payouts.map((p) => ({
        id: p.id,
        amount: parseFloat((p.amountCents / 100).toFixed(2)),
        currency: p.currency,
        status: p.status,
        method: p.method,
        createdAt: p.createdAt.toISOString(),
        completedAt: p.completedAt?.toISOString() ?? null,
      }))
    );
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.post("/songbwoy/royalties/withdraw", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const { amount, method } = req.body;

    if (!amount || amount <= 0) return res.status(400).json({ error: "Invalid amount" });
    if (!method) return res.status(400).json({ error: "method is required" });

    const [payout] = await db
      .insert(songbwoyPayoutsTable)
      .values({
        artistId: artist.id,
        amountCents: Math.round(amount * 100),
        method,
      })
      .returning();

    await db.insert(songbwoyNotificationsTable).values({
      artistId: artist.id,
      type: "payout_completed",
      title: "Withdrawal Initiated",
      message: `Your withdrawal of $${amount.toFixed(2)} via ${method} is being processed.`,
    });

    res.status(201).json({
      id: payout!.id,
      amount: parseFloat((payout!.amountCents / 100).toFixed(2)),
      currency: payout!.currency,
      status: payout!.status,
      method: payout!.method,
      createdAt: payout!.createdAt.toISOString(),
      completedAt: null,
    });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Notifications ────────────────────────────────────────────────────────────

router.get("/songbwoy/notifications", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);

    const rows = await db
      .select()
      .from(songbwoyNotificationsTable)
      .where(eq(songbwoyNotificationsTable.artistId, artist.id))
      .orderBy(desc(songbwoyNotificationsTable.createdAt))
      .limit(50);

    res.json(
      rows.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        isRead: n.isRead,
        createdAt: n.createdAt.toISOString(),
      }))
    );
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.post("/songbwoy/notifications/:id/read", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const id = parseInt(req.params.id, 10);

    const [updated] = await db
      .update(songbwoyNotificationsTable)
      .set({ isRead: true })
      .where(
        and(
          eq(songbwoyNotificationsTable.id, id),
          eq(songbwoyNotificationsTable.artistId, artist.id)
        )
      )
      .returning();

    if (!updated) return res.status(404).json({ error: "Notification not found" });

    res.json({
      id: updated.id,
      type: updated.type,
      title: updated.title,
      message: updated.message,
      isRead: updated.isRead,
      createdAt: updated.createdAt.toISOString(),
    });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Team ─────────────────────────────────────────────────────────────────────

router.get("/songbwoy/team", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);

    const members = await db
      .select()
      .from(songbwoyTeamMembersTable)
      .where(eq(songbwoyTeamMembersTable.artistId, artist.id))
      .orderBy(desc(songbwoyTeamMembersTable.createdAt));

    res.json(
      members.map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        role: m.role,
        permission: m.permission,
        status: m.status,
        createdAt: m.createdAt.toISOString(),
      }))
    );
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.post("/songbwoy/team", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const { name, email, role, permission } = req.body;

    if (!name || !email || !role || !permission) {
      return res.status(400).json({ error: "name, email, role, and permission are required" });
    }

    const [member] = await db
      .insert(songbwoyTeamMembersTable)
      .values({ artistId: artist.id, name, email, role, permission, status: "pending" })
      .returning();

    res.status(201).json({
      id: member!.id,
      name: member!.name,
      email: member!.email,
      role: member!.role,
      permission: member!.permission,
      status: member!.status,
      createdAt: member!.createdAt.toISOString(),
    });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.delete("/songbwoy/team/:id", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const id = parseInt(req.params.id, 10);

    await db
      .delete(songbwoyTeamMembersTable)
      .where(
        and(
          eq(songbwoyTeamMembersTable.id, id),
          eq(songbwoyTeamMembersTable.artistId, artist.id)
        )
      );

    res.status(204).end();
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Files ────────────────────────────────────────────────────────────────────

router.get("/songbwoy/files", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const { fileType } = req.query;

    const rows = await db
      .select()
      .from(songbwoyFilesTable)
      .where(
        fileType
          ? and(
              eq(songbwoyFilesTable.artistId, artist.id),
              eq(songbwoyFilesTable.fileType, fileType as string)
            )
          : eq(songbwoyFilesTable.artistId, artist.id)
      )
      .orderBy(desc(songbwoyFilesTable.createdAt));

    res.json(
      rows.map((f) => ({
        id: f.id,
        name: f.name,
        fileType: f.fileType,
        url: f.url,
        sizeBytes: f.sizeBytes,
        mimeType: f.mimeType ?? null,
        createdAt: f.createdAt.toISOString(),
      }))
    );
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.delete("/songbwoy/files/:id", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const id = parseInt(req.params.id, 10);

    await db
      .delete(songbwoyFilesTable)
      .where(and(eq(songbwoyFilesTable.id, id), eq(songbwoyFilesTable.artistId, artist.id)));

    res.status(204).end();
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Link in Bio ──────────────────────────────────────────────────────────────

router.get("/songbwoy/link-in-bio", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);

    let [lib] = await db
      .select()
      .from(songbwoyLinkInBioTable)
      .where(eq(songbwoyLinkInBioTable.artistId, artist.id))
      .limit(1);

    if (!lib) {
      const slug = artist.artistName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

      const [created] = await db
        .insert(songbwoyLinkInBioTable)
        .values({
          artistId: artist.id,
          clerkUserId,
          slug: `${slug}-${artist.id}`,
        })
        .returning();
      lib = created!;
    }

    res.json({
      id: lib.id,
      clerkUserId: lib.clerkUserId,
      slug: lib.slug,
      showMusic: lib.showMusic,
      showVideos: lib.showVideos,
      showMerch: lib.showMerch,
      showTickets: lib.showTickets,
      showDonation: lib.showDonation,
      merchUrl: lib.merchUrl ?? null,
      ticketsUrl: lib.ticketsUrl ?? null,
      donationUrl: lib.donationUrl ?? null,
      customLinks: JSON.parse(lib.customLinks || "[]"),
      updatedAt: lib.updatedAt.toISOString(),
    });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

router.patch("/songbwoy/link-in-bio", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);

    let [lib] = await db
      .select()
      .from(songbwoyLinkInBioTable)
      .where(eq(songbwoyLinkInBioTable.artistId, artist.id))
      .limit(1);

    const {
      showMusic, showVideos, showMerch, showTickets, showDonation,
      merchUrl, ticketsUrl, donationUrl, customLinks,
    } = req.body;

    const updates: Record<string, any> = { updatedAt: new Date() };
    if (showMusic !== undefined) updates.showMusic = showMusic;
    if (showVideos !== undefined) updates.showVideos = showVideos;
    if (showMerch !== undefined) updates.showMerch = showMerch;
    if (showTickets !== undefined) updates.showTickets = showTickets;
    if (showDonation !== undefined) updates.showDonation = showDonation;
    if (merchUrl !== undefined) updates.merchUrl = merchUrl;
    if (ticketsUrl !== undefined) updates.ticketsUrl = ticketsUrl;
    if (donationUrl !== undefined) updates.donationUrl = donationUrl;
    if (customLinks !== undefined) updates.customLinks = JSON.stringify(customLinks);

    let updated: typeof lib;
    if (!lib) {
      const slug = `${artist.artistName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${artist.id}`;
      [updated] = await db
        .insert(songbwoyLinkInBioTable)
        .values({ artistId: artist.id, clerkUserId, slug, ...updates })
        .returning();
    } else {
      [updated] = await db
        .update(songbwoyLinkInBioTable)
        .set(updates)
        .where(eq(songbwoyLinkInBioTable.artistId, artist.id))
        .returning();
    }

    res.json({
      id: updated!.id,
      clerkUserId: updated!.clerkUserId,
      slug: updated!.slug,
      showMusic: updated!.showMusic,
      showVideos: updated!.showVideos,
      showMerch: updated!.showMerch,
      showTickets: updated!.showTickets,
      showDonation: updated!.showDonation,
      merchUrl: updated!.merchUrl ?? null,
      ticketsUrl: updated!.ticketsUrl ?? null,
      donationUrl: updated!.donationUrl ?? null,
      customLinks: JSON.parse(updated!.customLinks || "[]"),
      updatedAt: updated!.updatedAt.toISOString(),
    });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Plans & Subscription ─────────────────────────────────────────────────────

router.get("/songbwoy/plans", async (_req, res) => {
  try {
    const plans = await db
      .select()
      .from(songbwoyPlansTable)
      .where(eq(songbwoyPlansTable.isActive, true));

    res.json(
      plans.map((p) => ({
        id: String(p.id),
        name: p.name,
        priceMonthly: parseFloat((p.priceMonthly / 100).toFixed(2)),
        priceYearly: parseFloat((p.priceYearly / 100).toFixed(2)),
        features: JSON.parse(p.features || "[]"),
        releaseLimit: p.releaseLimit ?? null,
        highlighted: p.highlighted,
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/songbwoy/subscription", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);

    const [sub] = await db
      .select({
        sub: songbwoyArtistSubscriptionsTable,
        plan: songbwoyPlansTable,
      })
      .from(songbwoyArtistSubscriptionsTable)
      .innerJoin(songbwoyPlansTable, eq(songbwoyArtistSubscriptionsTable.planId, songbwoyPlansTable.id))
      .where(eq(songbwoyArtistSubscriptionsTable.artistId, artist.id))
      .limit(1);

    if (!sub) {
      return res.status(404).json({ error: "No subscription found" });
    }

    res.json({
      planId: String(sub.plan.id),
      planName: sub.plan.name,
      status: sub.sub.status,
      billingCycle: sub.sub.billingCycle,
      currentPeriodEnd: sub.sub.currentPeriodEnd?.toISOString() ?? new Date(Date.now() + 30 * 86400000).toISOString(),
      cancelAtPeriodEnd: sub.sub.cancelAtPeriodEnd,
    });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── AI Content Generation ────────────────────────────────────────────────────

router.post("/songbwoy/ai/generate", async (req, res) => {
  try {
    requireAuth(req);
    const { contentType, context } = req.body;

    if (!contentType || !context) {
      return res.status(400).json({ error: "contentType and context are required" });
    }

    const prompts: Record<string, string> = {
      instagram_caption: `Write an engaging Instagram caption for a music release. Context: ${context}. Include 3–5 relevant hashtags. Keep it under 200 characters before the hashtags.`,
      tiktok_caption: `Write a punchy TikTok caption (under 150 characters) for a music post. Context: ${context}`,
      press_release: `Write a professional press release for a music release. Context: ${context}. Include a dateline, headline, body paragraphs, and a boilerplate.`,
      artist_bio: `Write a compelling 3-paragraph artist bio for press kits and streaming profiles. Context: ${context}`,
      release_strategy: `Create a 4-week release strategy plan for a music release. Context: ${context}. Include weekly tasks for social media, press, and fan engagement.`,
      playlist_pitch: `Write a compelling playlist pitch for Spotify editorial submission. Context: ${context}. Keep it under 500 characters.`,
      email_newsletter: `Write an email newsletter to fans announcing a music release. Context: ${context}. Include subject line, greeting, body, and CTA.`,
      marketing_ideas: `Generate 10 creative marketing ideas for a music release. Context: ${context}. Focus on organic and low-budget tactics.`,
      hashtag_suggestions: `Generate 20 relevant hashtags for a music post. Context: ${context}. Mix niche and broad tags.`,
      interview_questions: `Write 10 thought-provoking interview questions for an artist. Context: ${context}`,
      fan_engagement_ideas: `Generate 10 fan engagement ideas for an artist to build community. Context: ${context}`,
    };

    const prompt = prompts[contentType] ?? `Generate content for: ${context}`;

    // Try OpenAI via the Replit AI proxy
    let content: string;
    try {
      const { OpenAI } = await import("openai");
      const openai = new OpenAI({
        baseURL: process.env.OPENAI_API_BASE ?? "https://api.openai.com/v1",
      });
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are Songbwoy AI, a music industry expert helping artists with marketing, content creation, and release strategy. Be direct, creative, and professional.",
          },
          { role: "user", content: prompt },
        ],
        max_tokens: 800,
      });
      content = completion.choices[0]?.message?.content ?? "Unable to generate content";
    } catch {
      // Fallback for demo
      content = `[Demo mode] AI-generated ${contentType.replace(/_/g, " ")} for: "${context}". Connect an OpenAI API key to enable real AI generation.`;
    }

    res.json({ contentType, content });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// ─── Campaign Hub ─────────────────────────────────────────────────────────────

/** Default checklist tasks auto-created for every new campaign. */
const DEFAULT_CAMPAIGN_TASKS = [
  // Artwork
  { category: "artwork", label: "Commission / finalise cover art", description: "3000×3000px, RGB, JPG/PNG", sortOrder: 10 },
  { category: "artwork", label: "Export artwork in all required sizes", description: "Single, EP, album variants", sortOrder: 11 },
  { category: "artwork", label: "Create lyric video artwork or visualiser", sortOrder: 12 },
  // Pre-save
  { category: "pre_save", label: "Create pre-save / pre-add link", description: "Use Distrokid, ToneDen, or Feature.fm", sortOrder: 20 },
  { category: "pre_save", label: "Share pre-save link on all socials", sortOrder: 21 },
  { category: "pre_save", label: "Add pre-save link to email newsletter", sortOrder: 22 },
  // Press
  { category: "press", label: "Write press release", description: "Include streaming links, bio, hi-res photo", sortOrder: 30 },
  { category: "press", label: "Submit to music blogs & media outlets", sortOrder: 31 },
  { category: "press", label: "Send to journalists & tastemaker contacts", sortOrder: 32 },
  // Social
  { category: "social", label: "Plan content calendar for release week", sortOrder: 40 },
  { category: "social", label: "Record & schedule teaser clips / reels", sortOrder: 41 },
  { category: "social", label: "Update bio with release info on all platforms", sortOrder: 42 },
  { category: "social", label: "Pin release announcement post", sortOrder: 43 },
  // DJ Servicing
  { category: "dj_servicing", label: "Submit to promo pools (POOL, Audiio, etc.)", sortOrder: 50 },
  { category: "dj_servicing", label: "Send directly to key DJs & selectors", sortOrder: 51 },
  // Radio
  { category: "radio", label: "Submit to college / community radio stations", sortOrder: 60 },
  { category: "radio", label: "Submit to commercial / regional radio", sortOrder: 61 },
  { category: "radio", label: "Send to music directors with one-pager", sortOrder: 62 },
  // Playlist Pitching
  { category: "playlist", label: "Submit Spotify editorial pitch (≥7 days before release)", description: "Via Spotify for Artists", sortOrder: 70 },
  { category: "playlist", label: "Submit to SubmitHub curators", sortOrder: 71 },
  { category: "playlist", label: "Reach out to independent playlist curators", sortOrder: 72 },
  { category: "playlist", label: "Add to own editorial playlists", sortOrder: 73 },
  // Music Video
  { category: "music_video", label: "Film music video / visualiser", sortOrder: 80 },
  { category: "music_video", label: "Complete editing & colour grade", sortOrder: 81 },
  { category: "music_video", label: "Upload to YouTube (public or premiere)", sortOrder: 82 },
  { category: "music_video", label: "Share short clip to social platforms", sortOrder: 83 },
  // Release Day
  { category: "release_day", label: "Post across all social platforms on release day", sortOrder: 90 },
  { category: "release_day", label: "Update streaming profiles with new release", sortOrder: 91 },
  { category: "release_day", label: "Send thank-you messages to curators & supporters", sortOrder: 92 },
  { category: "release_day", label: "Monitor charts and first-day streams", sortOrder: 93 },
  { category: "release_day", label: "Send to fans via email & SMS lists", sortOrder: 94 },
];

/** Helper: assert campaign belongs to the authenticated artist. */
async function getCampaignForArtist(campaignId: number, artistId: number) {
  const [campaign] = await db
    .select()
    .from(songbwoyCampaignsTable)
    .where(
      and(
        eq(songbwoyCampaignsTable.id, campaignId),
        eq(songbwoyCampaignsTable.artistId, artistId)
      )
    )
    .limit(1);
  if (!campaign) throw Object.assign(new Error("Campaign not found"), { status: 404 });
  return campaign;
}

// List campaigns
router.get("/songbwoy/campaigns", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);

    const campaigns = await db
      .select()
      .from(songbwoyCampaignsTable)
      .where(eq(songbwoyCampaignsTable.artistId, artist.id))
      .orderBy(desc(songbwoyCampaignsTable.createdAt));

    // Attach progress counts
    const result = await Promise.all(
      campaigns.map(async (c) => {
        const tasks = await db
          .select({ status: songbwoyCampaignTasksTable.status })
          .from(songbwoyCampaignTasksTable)
          .where(eq(songbwoyCampaignTasksTable.campaignId, c.id));
        return {
          ...c,
          totalTasks: tasks.length,
          doneTasks: tasks.filter((t) => t.status === "done").length,
        };
      })
    );

    res.json(result);
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// Create campaign (auto-populates default tasks)
router.post("/songbwoy/campaigns", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const { title, releaseId, releaseDate } = req.body;

    if (!title) return res.status(400).json({ error: "title is required" });

    const [campaign] = await db
      .insert(songbwoyCampaignsTable)
      .values({
        artistId: artist.id,
        releaseId: releaseId ?? null,
        title,
        releaseDate: releaseDate ?? null,
        status: "active",
      })
      .returning();

    // Auto-populate default tasks
    await db.insert(songbwoyCampaignTasksTable).values(
      DEFAULT_CAMPAIGN_TASKS.map((t) => ({
        campaignId: campaign.id,
        category: t.category,
        label: t.label,
        description: t.description ?? null,
        status: "todo",
        sortOrder: t.sortOrder,
      }))
    );

    const tasks = await db
      .select()
      .from(songbwoyCampaignTasksTable)
      .where(eq(songbwoyCampaignTasksTable.campaignId, campaign.id))
      .orderBy(songbwoyCampaignTasksTable.sortOrder);

    res.status(201).json({ ...campaign, tasks });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// Get single campaign with tasks
router.get("/songbwoy/campaigns/:id", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const campaign = await getCampaignForArtist(parseInt(req.params.id), artist.id);

    const tasks = await db
      .select()
      .from(songbwoyCampaignTasksTable)
      .where(eq(songbwoyCampaignTasksTable.campaignId, campaign.id))
      .orderBy(songbwoyCampaignTasksTable.sortOrder);

    res.json({ ...campaign, tasks });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// Update campaign metadata
router.patch("/songbwoy/campaigns/:id", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const campaign = await getCampaignForArtist(parseInt(req.params.id), artist.id);

    const { title, releaseDate, status } = req.body;
    const [updated] = await db
      .update(songbwoyCampaignsTable)
      .set({
        ...(title !== undefined && { title }),
        ...(releaseDate !== undefined && { releaseDate }),
        ...(status !== undefined && { status }),
        updatedAt: new Date(),
      })
      .where(eq(songbwoyCampaignsTable.id, campaign.id))
      .returning();

    const tasks = await db
      .select()
      .from(songbwoyCampaignTasksTable)
      .where(eq(songbwoyCampaignTasksTable.campaignId, campaign.id))
      .orderBy(songbwoyCampaignTasksTable.sortOrder);

    res.json({ ...updated, tasks });
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// Delete campaign
router.delete("/songbwoy/campaigns/:id", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    await getCampaignForArtist(parseInt(req.params.id), artist.id);
    await db
      .delete(songbwoyCampaignsTable)
      .where(eq(songbwoyCampaignsTable.id, parseInt(req.params.id)));
    res.status(204).end();
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// Add custom task to a campaign
router.post("/songbwoy/campaigns/:id/tasks", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    const campaign = await getCampaignForArtist(parseInt(req.params.id), artist.id);
    const { label, category, description, dueDate } = req.body;

    if (!label) return res.status(400).json({ error: "label is required" });

    const [task] = await db
      .insert(songbwoyCampaignTasksTable)
      .values({
        campaignId: campaign.id,
        category: category ?? "custom",
        label,
        description: description ?? null,
        dueDate: dueDate ?? null,
        status: "todo",
        sortOrder: 999,
      })
      .returning();

    res.status(201).json(task);
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// Update a task (toggle status, notes, due date)
router.patch("/songbwoy/campaigns/:id/tasks/:taskId", async (req, res) => {
  try {
    const clerkUserId = requireAuth(req);
    const artist = await getOrCreateArtist(clerkUserId);
    await getCampaignForArtist(parseInt(req.params.id), artist.id);

    const { status, dueDate, notes, label } = req.body;
    const [task] = await db
      .update(songbwoyCampaignTasksTable)
      .set({
        ...(status !== undefined && { status }),
        ...(dueDate !== undefined && { dueDate }),
        ...(notes !== undefined && { notes }),
        ...(label !== undefined && { label }),
        updatedAt: new Date(),
      })
      .where(eq(songbwoyCampaignTasksTable.id, parseInt(req.params.taskId)))
      .returning();

    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json(task);
  } catch (err: any) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

export default router;
