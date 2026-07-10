import app from "./app";
import { logger } from "./lib/logger";
import { warmGraphs } from "./lib/osm/graph";
import { startLearnedTrafficRefresh } from "./lib/osm/traffic";

// Pre-build the offline routing graphs at startup so the first request
// doesn't pay the graph-construction cost.
warmGraphs();
startLearnedTrafficRefresh();

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
