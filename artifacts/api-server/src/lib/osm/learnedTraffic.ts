import { desc, gte } from "drizzle-orm";
import { db, tripSamplesTable } from "@workspace/db";
import { logger } from "../logger";
import { isUrbanCore } from "./traffic";
import type { TravelMode } from "./graph";

/**
 * Learned correction on top of the static time-of-day traffic heuristic.
 *
 * The static heuristic in `traffic.ts` is a reasonable starting guess with
 * zero data. As `trip_samples` accumulates real completed trips (via
 * POST /routing/trip-samples), this periodically aggregates
 * actual-vs-estimated ratios per (mode, weekday/weekend, hour bucket, urban)
 * bucket and blends that ratio into the static multiplier -- more real
 * samples in a bucket means the learned ratio counts for more.
 *
 * This intentionally runs on a timer against an in-memory cache rather than
 * hitting the database on every distance-matrix request.
 */

interface BucketKey {
  mode: TravelMode;
  isWeekend: boolean;
  hourBucket: number; // 0-5, each covering 4 hours
  urban: boolean;
}

interface BucketStats {
  sampleCount: number;
  meanActualOverEstimated: number;
}

function bucketKeyString(key: BucketKey): string {
  return `${key.mode}:${key.isWeekend ? "weekend" : "weekday"}:${key.hourBucket}:${key.urban ? "urban" : "rural"}`;
}

function hourBucketOf(hour: number): number {
  return Math.floor(hour / 4); // 6 buckets of 4 hours
}

let cache = new Map<string, BucketStats>();
let refreshTimer: NodeJS.Timeout | null = null;

const LOOKBACK_DAYS = 90;
// Below this many samples in a bucket, we don't trust the learned ratio at
// all and fall back entirely to the static heuristic.
const MIN_SAMPLES_TO_TRUST = 5;
// Above this many samples, the learned ratio fully replaces the heuristic.
const SAMPLES_FOR_FULL_TRUST = 50;

async function refreshCache(): Promise<void> {
  try {
    const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    const samples = await db
      .select()
      .from(tripSamplesTable)
      .where(gte(tripSamplesTable.departureTime, since))
      .orderBy(desc(tripSamplesTable.departureTime))
      .limit(20000);

    const sums = new Map<string, { sum: number; count: number }>();
    for (const sample of samples) {
      if (!sample.estimatedDurationSecondsNoTraffic || sample.estimatedDurationSecondsNoTraffic <= 0) continue;
      const mode = sample.mode as TravelMode;
      if (mode !== "driving" && mode !== "cycling" && mode !== "walking") continue;

      const day = sample.departureTime.getDay();
      const key: BucketKey = {
        mode,
        isWeekend: day === 0 || day === 6,
        hourBucket: hourBucketOf(sample.departureTime.getHours()),
        urban: isUrbanCore(sample.originLat, sample.originLng) || isUrbanCore(sample.destinationLat, sample.destinationLng),
      };
      const ratio = sample.actualDurationSeconds / sample.estimatedDurationSecondsNoTraffic;
      // Guard against corrupted/outlier reports skewing the model.
      if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 10) continue;

      const k = bucketKeyString(key);
      const entry = sums.get(k) ?? { sum: 0, count: 0 };
      entry.sum += ratio;
      entry.count += 1;
      sums.set(k, entry);
    }

    const next = new Map<string, BucketStats>();
    for (const [k, { sum, count }] of sums) {
      next.set(k, { sampleCount: count, meanActualOverEstimated: sum / count });
    }
    cache = next;
    logger.info({ buckets: cache.size, samplesConsidered: samples.length }, "Refreshed learned traffic cache");
  } catch (err) {
    logger.error({ err }, "Failed to refresh learned traffic cache");
  }
}

export function startLearnedTrafficRefresh(intervalMs = 10 * 60 * 1000): void {
  if (refreshTimer) return;
  void refreshCache();
  refreshTimer = setInterval(() => void refreshCache(), intervalMs);
}

/**
 * Blends the static heuristic multiplier with any learned ratio for this
 * bucket. Returns the static multiplier unchanged if there isn't enough
 * data yet.
 */
export function applyLearnedCorrection(
  staticMultiplier: number,
  mode: TravelMode,
  departureTime: Date,
  originUrban: boolean,
  destinationUrban: boolean,
): number {
  const day = departureTime.getDay();
  const key: BucketKey = {
    mode,
    isWeekend: day === 0 || day === 6,
    hourBucket: hourBucketOf(departureTime.getHours()),
    urban: originUrban || destinationUrban,
  };
  const stats = cache.get(bucketKeyString(key));
  if (!stats || stats.sampleCount < MIN_SAMPLES_TO_TRUST) {
    return staticMultiplier;
  }
  const trust = Math.min(1, stats.sampleCount / SAMPLES_FOR_FULL_TRUST);
  return staticMultiplier * (1 - trust) + stats.meanActualOverEstimated * trust;
}
