import { Router, type IRouter } from "express";
import {
  ComputeDistanceMatrixBody,
  ComputeDistanceMatrixResponse,
  GetRoutingCoverageResponse,
} from "@workspace/api-zod";
import { getGraph, getCoverageInfo, nearestNode, type TravelMode } from "../lib/osm/graph";
import { shortestPathsToTargets } from "../lib/osm/dijkstra";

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

  const { origins, destinations, mode } = parsed.data;
  const travelMode = mode as TravelMode;
  const graph = getGraph(travelMode);

  const snappedOrigins = origins.map((c) => nearestNode(travelMode, c.lat, c.lng));
  const snappedDestinations = destinations.map((c) => nearestNode(travelMode, c.lat, c.lng));
  const destinationNodeIds = snappedDestinations
    .filter((s): s is { nodeId: number; distanceMeters: number } => s !== null)
    .map((s) => s.nodeId);
  const uniqueDestinationNodeIds = Array.from(new Set(destinationNodeIds));

  const rows = snappedOrigins.map((origin) => {
    if (!origin) {
      return {
        elements: destinations.map(() => ({
          status: "point_too_far_from_road" as const,
          distanceMeters: null,
          durationSeconds: null,
        })),
      };
    }

    const pathsToTargets = shortestPathsToTargets(
      graph.adjacency,
      origin.nodeId,
      uniqueDestinationNodeIds,
    );

    const elements = snappedDestinations.map((destination) => {
      if (!destination) {
        return {
          status: "point_too_far_from_road" as const,
          distanceMeters: null,
          durationSeconds: null,
        };
      }
      const result = pathsToTargets.get(destination.nodeId);
      if (!result) {
        return {
          status: "no_route" as const,
          distanceMeters: null,
          durationSeconds: null,
        };
      }
      req.log.debug({ nodeId: destination.nodeId }, "resolved distance matrix element");
      return {
        status: "ok" as const,
        distanceMeters: Math.round(result.distanceMeters + origin.distanceMeters + destination.distanceMeters),
        durationSeconds: Math.round(result.durationSeconds),
      };
    });

    return { elements };
  });

  const data = ComputeDistanceMatrixResponse.parse({
    mode: travelMode,
    origins,
    destinations,
    rows,
  });
  res.json(data);
});

export default router;
