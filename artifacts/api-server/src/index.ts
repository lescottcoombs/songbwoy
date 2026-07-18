import app from "./app";
import { logger } from "./lib/logger";
import { warmGraphs } from "./lib/osm/graph";
import { startLearnedTrafficRefresh } from "./lib/osm/traffic";
import { startBillingDunningSweep } from "./routes/fleetBilling";
import { startPartnerAlertSweep } from "./routes/fleetPartnerPortal";
import { seedSongbwoyDemo } from "./lib/seedSongbwoy";

// Pre-build the offline routing graphs at startup so the first request
// doesn't pay the graph-construction cost.
warmGraphs();
startLearnedTrafficRefresh();
// Periodically escalates unresolved past_due subscriptions and re-notifies admins -- see
// runBillingDunningSweep in fleetBilling.ts for why this exists alongside the webhook handler.
startBillingDunningSweep();
// Periodically alerts partners about bookings approaching/past return time and
// low-battery ride vehicles they supply -- see runPartnerAlertSweep in
// fleetPartnerPortal.ts for why this exists alongside the immediate-insert call sites.
startPartnerAlertSweep();
// Seed Songbwoy demo data (idempotent — skips if tables already populated)
seedSongbwoyDemo().catch((err) => logger.warn({ err }, "[seed] Songbwoy seed failed (non-fatal)"));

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
