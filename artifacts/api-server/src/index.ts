import app from "./app";
import { logger } from "./lib/logger";
import { warmGraphs } from "./lib/osm/graph";
import { startLearnedTrafficRefresh } from "./lib/osm/traffic";
import { startBillingDunningSweep } from "./routes/fleetBilling";

// Pre-build the offline routing graphs at startup so the first request
// doesn't pay the graph-construction cost.
warmGraphs();
startLearnedTrafficRefresh();
// Periodically escalates unresolved past_due subscriptions and re-notifies admins -- see
// runBillingDunningSweep in fleetBilling.ts for why this exists alongside the webhook handler.
startBillingDunningSweep();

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
