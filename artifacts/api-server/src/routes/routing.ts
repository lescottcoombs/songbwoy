import { Router, type IRouter } from "express";
import { desc } from "drizzle-orm";
import { db, tripSamplesTable } from "@workspace/db";
import {
  ComputeDistanceMatrixBody,
  ComputeDistanceMatrixResponse,
  GetRoutingCoverageResponse,
  RecordTripSampleBody,
  RecordTripSampleResponse,
  ListTripSamplesResponse,
  ListTripSamplesQueryParams,
} from "@workspace/api-zod";
import { getGraph, getCoverageInfo, nearestNode, type TravelMode } from "../lib/osm/graph";
import { shortestPathsToTargets } from "../lib/osm/dijkstra";
import { getTrafficContext, isUrbanCore } from "../lib/osm/traffic";

const router: IRouter = Router();

router.get("/routing/coverage", (_req, res) => {
  const info = getCoverageInfo();
  const data = GetRoutingCoverageResponse.parse({
    ...info,
    supportedModes: ["driving", "cycling", "walking"],
  });
  res.json(data);
});

router.post("/routing/distance-matrix", (req, res): void => {
  const parsed = ComputeDistanceMatrixBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { origins, destinations, mode, departureTime: departureTimeInput } = parsed.data;
  const travelMode = mode as TravelMode;
  const graph = getGraph(travelMode);
  const departureTime = departureTimeInput ? new Date(departureTimeInput) : new Date();

  const snappedOrigins = origins.map((c) => nearestNode(travelMode, c.lat, c.lng));
  const snappedDestinations = destinations.map((c) => nearestNode(travelMode, c.lat, c.lng));
  const destinationNodeIds = snappedDestinations
    .filter((s): s is { nodeId: number; distanceMeters: number } => s !== null)
    .map((s) => s.nodeId);
  const uniqueDestinationNodeIds = Array.from(new Set(destinationNodeIds));

  let sawRushHour = false;
  let representativeTrafficIso = departureTime.toISOString();

  const rows = origins.map((originCoord, originIndex) => {
    const origin = snappedOrigins[originIndex];
    if (!origin) {
      return {
        elements: destinations.map(() => ({
          status: "point_too_far_from_road" as const,
          distanceMeters: null,
          durationSeconds: null,
          durationSecondsNoTraffic: null,
        })),
      };
    }

    const pathsToTargets = shortestPathsToTargets(
      graph.adjacency,
      origin.nodeId,
      uniqueDestinationNodeIds,
    );
    const originUrban = isUrbanCore(originCoord.lat, originCoord.lng);

    const elements = destinations.map((destinationCoord, destinationIndex) => {
      const destination = snappedDestinations[destinationIndex];
      if (!destination) {
        return {
          status: "point_too_far_from_road" as const,
          distanceMeters: null,
          durationSeconds: null,
          durationSecondsNoTraffic: null,
        };
      }
      const result = pathsToTargets.get(destination.nodeId);
      if (!result) {
        return {
          status: "no_route" as const,
          distanceMeters: null,
          durationSeconds: null,
          durationSecondsNoTraffic: null,
        };
      }

      const destinationUrban = isUrbanCore(destinationCoord.lat, destinationCoord.lng);
      const traffic = getTrafficContext(travelMode, departureTime, originUrban, destinationUrban);
      if (traffic.isRushHour) sawRushHour = true;
      representativeTrafficIso = traffic.departureTime;

      const durationSecondsNoTraffic = result.durationSeconds;
      const durationSeconds = durationSecondsNoTraffic * traffic.multiplier;

      return {
        status: "ok" as const,
        distanceMeters: Math.round(
          result.distanceMeters + origin.distanceMeters + destination.distanceMeters,
        ),
        durationSeconds: Math.round(durationSeconds),
        durationSecondsNoTraffic: Math.round(durationSecondsNoTraffic),
      };
    });

    return { elements };
  });

  const data = ComputeDistanceMatrixResponse.parse({
    mode: travelMode,
    origins,
    destinations,
    rows,
    traffic: {
      model: "time_of_day_heuristic",
      departureTime: representativeTrafficIso,
      isRushHour: sawRushHour,
    },
  });
  res.json(data);
});

router.post("/routing/trip-samples", async (req, res): Promise<void> => {
  const parsed = RecordTripSampleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { origin, destination, mode, tripType, departureTime, actualDurationSeconds, actualDistanceMeters } =
    parsed.data;

  const [sample] = await db
    .insert(tripSamplesTable)
    .values({
      originLat: origin.lat,
      originLng: origin.lng,
      destinationLat: destination.lat,
      destinationLng: destination.lng,
      mode,
      tripType,
      departureTime: new Date(departureTime),
      actualDurationSeconds,
      actualDistanceMeters: actualDistanceMeters ?? null,
    })
    .returning();

  req.log.info({ tripSampleId: sample.id, mode, tripType }, "Recorded trip sample");

  res.status(201).json(
    RecordTripSampleResponse.parse({
      origin: { lat: sample.originLat, lng: sample.originLng },
      destination: { lat: sample.destinationLat, lng: sample.destinationLng },
      mode: sample.mode,
      tripType: sample.tripType,
      departureTime: sample.departureTime.toISOString(),
      actualDurationSeconds: sample.actualDurationSeconds,
      actualDistanceMeters: sample.actualDistanceMeters,
      id: sample.id,
      createdAt: sample.createdAt.toISOString(),
    }),
  );
});

router.get("/routing/trip-samples", async (req, res): Promise<void> => {
  const query = ListTripSamplesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const samples = await db
    .select()
    .from(tripSamplesTable)
    .orderBy(desc(tripSamplesTable.createdAt))
    .limit(query.data.limit);

  res.json(
    ListTripSamplesResponse.parse(
      samples.map((sample) => ({
        origin: { lat: sample.originLat, lng: sample.originLng },
        destination: { lat: sample.destinationLat, lng: sample.destinationLng },
        mode: sample.mode,
        tripType: sample.tripType,
        departureTime: sample.departureTime.toISOString(),
        actualDurationSeconds: sample.actualDurationSeconds,
        actualDistanceMeters: sample.actualDistanceMeters,
        id: sample.id,
        createdAt: sample.createdAt.toISOString(),
      })),
    ),
  );
});

export default router;
