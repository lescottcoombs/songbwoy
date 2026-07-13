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
  GetDirectionsBody,
  GetDirectionsResponse,
  GeocodeAddressQueryParams,
  GeocodeAddressResponse,
} from "@workspace/api-zod";
import {
  getGraph,
  getCoverageInfo,
  resolveTerritoryForPoint,
  getNodeCoordinate,
  type TravelMode,
} from "../lib/osm/graph";
import { listTerritorySlugs, getTerritory } from "../lib/osm/territories";
import { shortestPathsToTargets, reconstructPath } from "../lib/osm/dijkstra";
import { getTrafficContext, isUrbanCore, applyLearnedCorrection } from "../lib/osm/traffic";
import { searchPlaces } from "../lib/osm/geocode";

const router: IRouter = Router();

router.get("/routing/coverage", (_req, res) => {
  const territories = listTerritorySlugs().map((slug) => {
    const info = getCoverageInfo(slug);
    const ferryLegs = getTerritory(slug)!.ferryLegs;
    return {
      ...info,
      ferryLegs: ferryLegs.map((leg) => ({
        from: leg.from.name,
        to: leg.to.name,
        durationSeconds: leg.durationSeconds,
        notes: leg.notes,
      })),
    };
  });
  const data = GetRoutingCoverageResponse.parse({
    supportedModes: ["driving", "cycling", "walking"],
    territories,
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
  const departureTime = departureTimeInput ? new Date(departureTimeInput) : new Date();

  const snappedOrigins = origins.map((c) => resolveTerritoryForPoint(travelMode, c.lat, c.lng));
  const snappedDestinations = destinations.map((c) => resolveTerritoryForPoint(travelMode, c.lat, c.lng));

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
          viaFerry: false,
        })),
      };
    }

    // Only destinations in the same territory as this origin are reachable --
    // there are no roads/ferries connecting different countries.
    const destinationNodeIdsSameTerritory = snappedDestinations
      .filter((s): s is { territory: string; nodeId: number; distanceMeters: number } => s !== null && s.territory === origin.territory)
      .map((s) => s.nodeId);
    const uniqueDestinationNodeIds = Array.from(new Set(destinationNodeIdsSameTerritory));

    const graph = getGraph(origin.territory, travelMode);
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
          viaFerry: false,
        };
      }
      if (destination.territory !== origin.territory) {
        return {
          status: "no_route" as const,
          distanceMeters: null,
          durationSeconds: null,
          durationSecondsNoTraffic: null,
          viaFerry: false,
        };
      }
      const result = pathsToTargets.results.get(destination.nodeId);
      if (!result) {
        return {
          status: "no_route" as const,
          distanceMeters: null,
          durationSeconds: null,
          durationSecondsNoTraffic: null,
          viaFerry: false,
        };
      }

      const destinationUrban = isUrbanCore(destinationCoord.lat, destinationCoord.lng);
      const traffic = getTrafficContext(travelMode, departureTime, originUrban, destinationUrban);
      const multiplier = applyLearnedCorrection(
        traffic.multiplier,
        travelMode,
        departureTime,
        originUrban,
        destinationUrban,
      );
      if (traffic.isRushHour) sawRushHour = true;
      representativeTrafficIso = traffic.departureTime;

      const durationSecondsNoTraffic = result.durationSeconds;
      const durationSeconds = durationSecondsNoTraffic * multiplier;

      return {
        status: "ok" as const,
        distanceMeters: Math.round(
          result.distanceMeters + origin.distanceMeters + destination.distanceMeters,
        ),
        durationSeconds: Math.round(durationSeconds),
        durationSecondsNoTraffic: Math.round(durationSecondsNoTraffic),
        viaFerry: result.viaFerry,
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
  const travelMode = mode as TravelMode;

  // Compute what the offline engine would have estimated (no traffic) for
  // this same trip, so it can be compared against the actual reported time.
  let estimatedDurationSecondsNoTraffic: number | null = null;
  const originNode = resolveTerritoryForPoint(travelMode, origin.lat, origin.lng);
  const destinationNode = resolveTerritoryForPoint(travelMode, destination.lat, destination.lng);
  if (originNode && destinationNode && originNode.territory === destinationNode.territory) {
    const graph = getGraph(originNode.territory, travelMode);
    const { results } = shortestPathsToTargets(graph.adjacency, originNode.nodeId, [destinationNode.nodeId]);
    const result = results.get(destinationNode.nodeId);
    if (result) estimatedDurationSecondsNoTraffic = result.durationSeconds;
  }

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
      estimatedDurationSecondsNoTraffic,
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
      estimatedDurationSecondsNoTraffic: sample.estimatedDurationSecondsNoTraffic,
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
        estimatedDurationSecondsNoTraffic: sample.estimatedDurationSecondsNoTraffic,
      })),
    ),
  );
});

router.post("/routing/directions", (req, res): void => {
  const parsed = GetDirectionsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { origin, destination, mode, departureTime: departureTimeInput } = parsed.data;
  const travelMode = mode as TravelMode;
  const departureTime = departureTimeInput ? new Date(departureTimeInput) : new Date();

  const originNode = resolveTerritoryForPoint(travelMode, origin.lat, origin.lng);
  const destinationNode = resolveTerritoryForPoint(travelMode, destination.lat, destination.lng);
  if (!originNode || !destinationNode) {
    res.json(
      GetDirectionsResponse.parse({
        status: "point_too_far_from_road",
        mode: travelMode,
        distanceMeters: null,
        durationSeconds: null,
        durationSecondsNoTraffic: null,
        viaFerry: false,
        geometry: [],
        steps: [],
      }),
    );
    return;
  }

  if (originNode.territory !== destinationNode.territory) {
    res.json(
      GetDirectionsResponse.parse({
        status: "no_route",
        mode: travelMode,
        distanceMeters: null,
        durationSeconds: null,
        durationSecondsNoTraffic: null,
        viaFerry: false,
        geometry: [],
        steps: [],
      }),
    );
    return;
  }

  const graph = getGraph(originNode.territory, travelMode);
  const { results, predecessor } = shortestPathsToTargets(graph.adjacency, originNode.nodeId, [
    destinationNode.nodeId,
  ]);
  const result = results.get(destinationNode.nodeId);
  const route = reconstructPath(predecessor, originNode.nodeId, destinationNode.nodeId);

  if (!result || !route) {
    res.json(
      GetDirectionsResponse.parse({
        status: "no_route",
        mode: travelMode,
        distanceMeters: null,
        durationSeconds: null,
        durationSecondsNoTraffic: null,
        viaFerry: false,
        geometry: [],
        steps: [],
      }),
    );
    return;
  }

  const originUrban = isUrbanCore(origin.lat, origin.lng);
  const destinationUrban = isUrbanCore(destination.lat, destination.lng);
  const traffic = getTrafficContext(travelMode, departureTime, originUrban, destinationUrban);
  const multiplier = applyLearnedCorrection(traffic.multiplier, travelMode, departureTime, originUrban, destinationUrban);

  const geometry = route.nodeIds.map((nodeId) => getNodeCoordinate(originNode.territory, nodeId));

  function bearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
    const x =
      Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
      Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
    return (Math.atan2(y, x) * 180) / Math.PI;
  }

  const steps: { instruction: string; distanceMeters: number; durationSeconds: number; isFerry: boolean }[] = [];
  let prevBearing: number | null = null;
  for (let i = 0; i < route.segmentIsFerry.length; i++) {
    const from = geometry[i];
    const to = geometry[i + 1];
    const isFerry = route.segmentIsFerry[i];
    const distanceMeters = route.segmentDistanceMeters[i];
    const durationSeconds = route.segmentDurationSeconds[i] * (isFerry ? 1 : multiplier);

    let instruction: string;
    if (isFerry) {
      instruction = "Board ferry across water crossing";
      prevBearing = null;
    } else {
      const currentBearing = bearing(from, to);
      if (prevBearing === null) {
        instruction = "Head out";
      } else {
        let delta = currentBearing - prevBearing;
        while (delta > 180) delta -= 360;
        while (delta < -180) delta += 360;
        if (delta > 25) instruction = "Turn right";
        else if (delta < -25) instruction = "Turn left";
        else instruction = "Continue straight";
      }
      prevBearing = currentBearing;
    }

    steps.push({ instruction, distanceMeters: Math.round(distanceMeters), durationSeconds: Math.round(durationSeconds), isFerry });
  }

  const durationSecondsNoTraffic = result.durationSeconds;
  const durationSeconds =
    durationSecondsNoTraffic === 0
      ? 0
      : steps.reduce((sum, s) => sum + s.durationSeconds, 0);

  res.json(
    GetDirectionsResponse.parse({
      status: "ok",
      mode: travelMode,
      distanceMeters: Math.round(result.distanceMeters + originNode.distanceMeters + destinationNode.distanceMeters),
      durationSeconds: Math.round(durationSeconds),
      durationSecondsNoTraffic: Math.round(durationSecondsNoTraffic),
      viaFerry: result.viaFerry,
      geometry,
      steps,
      traffic: {
        model: "time_of_day_heuristic",
        departureTime: traffic.departureTime,
        isRushHour: traffic.isRushHour,
      },
    }),
  );
});

router.get("/routing/geocode", (req, res): void => {
  const parsed = GeocodeAddressQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const matches = searchPlaces(parsed.data.query, parsed.data.limit);
  res.json(GeocodeAddressResponse.parse(matches));
});

export default router;
