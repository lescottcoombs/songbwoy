/**
 * Seeds Songbwoy demo data. Safe to run multiple times (uses ON CONFLICT DO NOTHING).
 * Called once at server startup if tables are empty.
 */
import { eq, count } from "drizzle-orm";
import {
  db,
  songbwoyPlansTable,
  songbwoyArtistsTable,
  songbwoyReleasesTable,
  songbwoyRoyaltiesTable,
  songbwoyNotificationsTable,
  songbwoyFilesTable,
  songbwoyTeamMembersTable,
  songbwoyArtistSubscriptionsTable,
  songbwoyCampaignsTable,
  songbwoyCampaignTasksTable,
} from "@workspace/db";

const DEMO_CLERK_USER = "demo_artist_01";

export async function seedSongbwoyDemo() {
  // ── Plans ────────────────────────────────────────────────────────────────
  const [planCount] = await db.select({ n: count() }).from(songbwoyPlansTable);
  if ((planCount?.n ?? 0) === 0) {
    await db.insert(songbwoyPlansTable).values([
      {
        code: "free",
        name: "Free",
        priceMonthly: 0,
        priceYearly: 0,
        features: JSON.stringify([
          "2 releases per year",
          "Spotify, Apple Music & 5 more DSPs",
          "Basic analytics",
          "Songbwoy keeps 15% royalty share",
        ]),
        releaseLimit: 2,
        highlighted: false,
      },
      {
        code: "pro",
        name: "Pro",
        priceMonthly: 1999, // $19.99
        priceYearly: 17990, // $179.90
        features: JSON.stringify([
          "Unlimited releases",
          "All 15+ DSPs including TikTok",
          "Advanced analytics & CSV export",
          "Split payments",
          "AI assistant (50 generations/mo)",
          "Keep 100% of royalties",
          "Link in Bio",
          "Priority support",
        ]),
        releaseLimit: null,
        highlighted: true,
      },
      {
        code: "elite",
        name: "Elite",
        priceMonthly: 4999, // $49.99
        priceYearly: 47990, // $479.90
        features: JSON.stringify([
          "Everything in Pro",
          "Label dashboard (up to 10 artists)",
          "Unlimited AI generations",
          "AI Release Score",
          "Smart Release Planner",
          "Team accounts (up to 5 members)",
          "Dedicated account manager",
          "YouTube Content ID",
        ]),
        releaseLimit: null,
        highlighted: false,
      },
    ]);
    console.log("[seed] Songbwoy plans seeded");
  }

  // ── Demo Artist ──────────────────────────────────────────────────────────
  const [artistCount] = await db.select({ n: count() }).from(songbwoyArtistsTable);
  if ((artistCount?.n ?? 0) === 0) {
    const [artist] = await db
      .insert(songbwoyArtistsTable)
      .values({
        clerkUserId: DEMO_CLERK_USER,
        artistName: "Nova Pulse",
        bio: "Electronic soul artist blending Afrobeats, R&B, and future bass. Born in Lagos, based everywhere.",
        website: "https://novapulse.music",
        bookingEmail: "booking@novapulse.music",
        instagramUrl: "https://instagram.com/novapulsemusic",
        tiktokUrl: "https://tiktok.com/@novapulse",
        spotifyUrl: "https://open.spotify.com/artist/demo",
      })
      .returning();

    // Subscription for demo artist (free plan)
    const [freePlan] = await db
      .select()
      .from(songbwoyPlansTable)
      .where(eq(songbwoyPlansTable.code, "free"))
      .limit(1);

    if (freePlan && artist) {
      await db
        .insert(songbwoyArtistSubscriptionsTable)
        .values({
          artistId: artist.id,
          planId: freePlan.id,
          status: "active",
          billingCycle: "monthly",
          currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
        })
        .onConflictDoNothing();
    }

    // ── Releases ──────────────────────────────────────────────────────────
    if (artist) {
      const releases = await db
        .insert(songbwoyReleasesTable)
        .values([
          {
            clerkUserId: DEMO_CLERK_USER,
            artistId: artist.id,
            title: "Midnight Frequency",
            genre: "Afrobeats",
            mood: "Energetic",
            language: "English",
            explicit: false,
            isrc: "USRC17607839",
            writers: "Nova Pulse, Kemi Adeyemi",
            producers: "BeatForge Studios",
            copyright: "2024 Nova Pulse Music",
            dsps: "spotify,apple_music,tidal,deezer,youtube_music,amazon_music",
            status: "live",
            artworkUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&h=400&fit=crop",
            audioUrl: "https://example.com/midnight-frequency.mp3",
            releaseScore: 87,
          },
          {
            clerkUserId: DEMO_CLERK_USER,
            artistId: artist.id,
            title: "Solar Wind (feat. Amara)",
            genre: "R&B",
            mood: "Chill",
            language: "English",
            explicit: false,
            writers: "Nova Pulse, Amara Johnson",
            producers: "Nova Pulse",
            dsps: "spotify,apple_music,tidal",
            status: "live",
            artworkUrl: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&h=400&fit=crop",
            audioUrl: "https://example.com/solar-wind.mp3",
            releaseScore: 73,
          },
          {
            clerkUserId: DEMO_CLERK_USER,
            artistId: artist.id,
            title: "Lagos to London",
            genre: "Afrobeats",
            mood: "Happy",
            language: "English",
            explicit: false,
            writers: "Nova Pulse",
            producers: "Djembe House",
            dsps: "spotify,apple_music,tidal,deezer,youtube_music",
            status: "scheduled",
            artworkUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=400&h=400&fit=crop",
            scheduledAt: new Date(Date.now() + 14 * 86400000),
          },
          {
            clerkUserId: DEMO_CLERK_USER,
            artistId: artist.id,
            title: "Echo Chamber",
            genre: "Electronic",
            mood: "Dark",
            language: "English",
            explicit: true,
            dsps: "",
            status: "draft",
          },
        ])
        .returning();

      // ── Royalties (12 months of seeded data) ─────────────────────────
      const platforms = [
        { name: "spotify", weight: 0.42 },
        { name: "apple_music", weight: 0.28 },
        { name: "tidal", weight: 0.10 },
        { name: "deezer", weight: 0.08 },
        { name: "youtube_music", weight: 0.07 },
        { name: "amazon_music", weight: 0.05 },
      ];

      const royaltyRows = [];
      for (let m = 11; m >= 0; m--) {
        const d = new Date();
        d.setMonth(d.getMonth() - m);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const totalStreams = Math.floor(15000 + Math.random() * 40000);
        for (const p of platforms) {
          royaltyRows.push({
            artistId: artist.id,
            yearMonth: ym,
            platform: p.name,
            streamCount: Math.floor(totalStreams * p.weight),
            amountCents: Math.floor(totalStreams * p.weight * 0.4), // ~$0.004/stream
          });
        }
      }
      await db.insert(songbwoyRoyaltiesTable).values(royaltyRows);

      // ── Notifications ─────────────────────────────────────────────────
      await db.insert(songbwoyNotificationsTable).values([
        {
          artistId: artist.id,
          type: "release_live",
          title: "🎉 Release is Live!",
          message: '"Midnight Frequency" is now live on Spotify, Apple Music, and 4 more platforms.',
          isRead: true,
        },
        {
          artistId: artist.id,
          type: "royalty_statement",
          title: "📊 Monthly Royalty Statement Ready",
          message: "Your earnings for last month are ready to view. You earned $847.32 across all platforms.",
          isRead: true,
        },
        {
          artistId: artist.id,
          type: "promo_tip",
          title: "💡 Boost Your Streams",
          message: '"Midnight Frequency" has been added to 3 editorial playlists. Submit a playlist pitch to grow further!',
          isRead: false,
        },
        {
          artistId: artist.id,
          type: "distribution_update",
          title: "📅 Scheduled Release Confirmed",
          message: '"Lagos to London" is confirmed for distribution. It will go live in 14 days.',
          isRead: false,
        },
      ]);

      // ── Files ─────────────────────────────────────────────────────────
      await db.insert(songbwoyFilesTable).values([
        {
          artistId: artist.id,
          name: "midnight-frequency-master.wav",
          fileType: "master",
          url: "https://example.com/files/mf-master.wav",
          sizeBytes: 87654321,
          mimeType: "audio/wav",
        },
        {
          artistId: artist.id,
          name: "midnight-frequency-artwork-3000.jpg",
          fileType: "artwork",
          url: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400",
          sizeBytes: 2456789,
          mimeType: "image/jpeg",
        },
        {
          artistId: artist.id,
          name: "nova-pulse-press-photo-2024.jpg",
          fileType: "press_photo",
          url: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400",
          sizeBytes: 3456789,
          mimeType: "image/jpeg",
        },
        {
          artistId: artist.id,
          name: "solar-wind-lyrics.txt",
          fileType: "lyrics",
          url: "https://example.com/files/solar-wind-lyrics.txt",
          sizeBytes: 4567,
          mimeType: "text/plain",
        },
      ]);

      // ── Team Members ──────────────────────────────────────────────────
      await db.insert(songbwoyTeamMembersTable).values([
        {
          artistId: artist.id,
          name: "Kemi Adeyemi",
          email: "kemi@beatforge.co",
          role: "manager",
          permission: "admin",
          status: "active",
        },
        {
          artistId: artist.id,
          name: "James Liu",
          email: "james@promo.agency",
          role: "assistant",
          permission: "upload",
          status: "pending",
        },
      ]);

      console.log(`[seed] Songbwoy demo data seeded for artist ${artist.id}`);
    }
  }

  // ── Demo Campaigns (standalone guard — runs independently of plan seed) ────
  const [campCount] = await db.select({ n: count() }).from(songbwoyCampaignsTable);
  if ((campCount?.n ?? 0) === 0) {
    // Need the demo artist and their releases
    const [demoArtist] = await db
      .select()
      .from(songbwoyArtistsTable)
      .where(eq(songbwoyArtistsTable.clerkUserId, DEMO_CLERK_USER))
      .limit(1);

    if (demoArtist) {
      const releases = await db
        .select()
        .from(songbwoyReleasesTable)
        .where(eq(songbwoyReleasesTable.artistId, demoArtist.id))
        .limit(2);

      // Campaign 1: active, mid-flight
      const [camp1] = await db.insert(songbwoyCampaignsTable).values({
        artistId: demoArtist.id,
        releaseId: releases[0]?.id ?? null,
        title: "Midnight Frequency — Summer Drop",
        releaseDate: "2026-08-15",
        status: "active",
      }).returning();

      await db.insert(songbwoyCampaignTasksTable).values([
        { campaignId: camp1.id, category: "artwork",      label: "Commission / finalise cover art",               description: "3000×3000px, RGB, JPG/PNG",           sortOrder: 10, status: "done",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "artwork",      label: "Export artwork in all required sizes",           description: "Single, EP, album variants",          sortOrder: 11, status: "done",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "artwork",      label: "Create lyric video artwork or visualiser",       description: null,                                  sortOrder: 12, status: "in_progress", dueDate: "2026-07-28", notes: "Working with motion designer" },
        { campaignId: camp1.id, category: "pre_save",     label: "Create pre-save / pre-add link",                description: "Use Distrokid, ToneDen, or Feature.fm", sortOrder: 20, status: "done",      dueDate: null, notes: null },
        { campaignId: camp1.id, category: "pre_save",     label: "Share pre-save link on all socials",            description: null,                                  sortOrder: 21, status: "done",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "pre_save",     label: "Add pre-save link to email newsletter",         description: null,                                  sortOrder: 22, status: "todo",        dueDate: "2026-07-25", notes: null },
        { campaignId: camp1.id, category: "press",        label: "Write press release",                           description: "Include streaming links, bio, hi-res photo", sortOrder: 30, status: "done", dueDate: null, notes: null },
        { campaignId: camp1.id, category: "press",        label: "Submit to music blogs & media outlets",         description: null,                                  sortOrder: 31, status: "in_progress", dueDate: "2026-08-01", notes: null },
        { campaignId: camp1.id, category: "press",        label: "Send to journalists & tastemaker contacts",     description: null,                                  sortOrder: 32, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "social",       label: "Plan content calendar for release week",        description: null,                                  sortOrder: 40, status: "done",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "social",       label: "Record & schedule teaser clips / reels",        description: null,                                  sortOrder: 41, status: "in_progress", dueDate: "2026-08-05", notes: null },
        { campaignId: camp1.id, category: "social",       label: "Update bio with release info on all platforms", description: null,                                  sortOrder: 42, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "social",       label: "Pin release announcement post",                 description: null,                                  sortOrder: 43, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "dj_servicing", label: "Submit to promo pools (POOL, Audiio, etc.)",    description: null,                                  sortOrder: 50, status: "done",        dueDate: null, notes: "Sent to POOL and Audiio" },
        { campaignId: camp1.id, category: "dj_servicing", label: "Send directly to key DJs & selectors",         description: null,                                  sortOrder: 51, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "radio",        label: "Submit to college / community radio stations",  description: null,                                  sortOrder: 60, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "radio",        label: "Submit to commercial / regional radio",        description: null,                                  sortOrder: 61, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "radio",        label: "Send to music directors with one-pager",       description: null,                                  sortOrder: 62, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "playlist",     label: "Submit Spotify editorial pitch (≥7 days before release)", description: "Via Spotify for Artists",  sortOrder: 70, status: "done",        dueDate: null, notes: "Submitted 3 weeks early" },
        { campaignId: camp1.id, category: "playlist",     label: "Submit to SubmitHub curators",                 description: null,                                  sortOrder: 71, status: "in_progress", dueDate: "2026-08-01", notes: null },
        { campaignId: camp1.id, category: "playlist",     label: "Reach out to independent playlist curators",   description: null,                                  sortOrder: 72, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "playlist",     label: "Add to own editorial playlists",               description: null,                                  sortOrder: 73, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "music_video",  label: "Film music video / visualiser",                description: null,                                  sortOrder: 80, status: "done",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "music_video",  label: "Complete editing & colour grade",              description: null,                                  sortOrder: 81, status: "in_progress", dueDate: "2026-08-08", notes: null },
        { campaignId: camp1.id, category: "music_video",  label: "Upload to YouTube (public or premiere)",       description: null,                                  sortOrder: 82, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "music_video",  label: "Share short clip to social platforms",         description: null,                                  sortOrder: 83, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "release_day",  label: "Post across all social platforms on release day", description: null,                               sortOrder: 90, status: "todo",        dueDate: "2026-08-15", notes: null },
        { campaignId: camp1.id, category: "release_day",  label: "Update streaming profiles with new release",   description: null,                                  sortOrder: 91, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "release_day",  label: "Send thank-you messages to curators & supporters", description: null,                              sortOrder: 92, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "release_day",  label: "Monitor charts and first-day streams",         description: null,                                  sortOrder: 93, status: "todo",        dueDate: null, notes: null },
        { campaignId: camp1.id, category: "release_day",  label: "Send to fans via email & SMS lists",           description: null,                                  sortOrder: 94, status: "todo",        dueDate: null, notes: null },
      ]);

      // Campaign 2: completed
      const [camp2] = await db.insert(songbwoyCampaignsTable).values({
        artistId: demoArtist.id,
        releaseId: releases[1]?.id ?? null,
        title: "Neon Haze — Spring Single",
        releaseDate: "2026-04-12",
        status: "completed",
      }).returning();

      await db.insert(songbwoyCampaignTasksTable).values([
        { campaignId: camp2.id, category: "artwork",     label: "Commission / finalise cover art",               description: null, sortOrder: 10, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "artwork",     label: "Export artwork in all required sizes",          description: null, sortOrder: 11, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "pre_save",    label: "Create pre-save / pre-add link",               description: null, sortOrder: 20, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "pre_save",    label: "Share pre-save link on all socials",           description: null, sortOrder: 21, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "press",       label: "Write press release",                          description: null, sortOrder: 30, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "press",       label: "Submit to music blogs & media outlets",        description: null, sortOrder: 31, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "social",      label: "Plan content calendar for release week",       description: null, sortOrder: 40, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "social",      label: "Record & schedule teaser clips / reels",       description: null, sortOrder: 41, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "playlist",    label: "Submit Spotify editorial pitch",               description: null, sortOrder: 70, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "playlist",    label: "Submit to SubmitHub curators",                 description: null, sortOrder: 71, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "release_day", label: "Post across all social platforms on release day", description: null, sortOrder: 90, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "release_day", label: "Update streaming profiles with new release",   description: null, sortOrder: 91, status: "done", dueDate: null, notes: null },
        { campaignId: camp2.id, category: "release_day", label: "Monitor charts and first-day streams",         description: null, sortOrder: 93, status: "done", dueDate: null, notes: null },
      ]);

      console.log(`[seed] Songbwoy campaign demo data seeded`);
    }
  }
}
