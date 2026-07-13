import { Router, type IRouter } from "express";
import healthRouter from "./health";
import routingRouter from "./routing";
import businessesRouter from "./businesses";
import fleetOrganizationsRouter from "./fleetOrganizations";
import fleetStaffRouter from "./fleetStaff";
import fleetVehiclesRouter from "./fleetVehicles";
import fleetZonesRouter from "./fleetZones";
import fleetRatePlansRouter from "./fleetRatePlans";
import fleetMaintenanceRouter from "./fleetMaintenance";
import fleetRidesRouter from "./fleetRides";
import fleetPartnersRouter from "./fleetPartners";
import fleetBookingsRouter from "./fleetBookings";
import fleetSummaryRouter from "./fleetSummary";
import fleetBillingRouter from "./fleetBilling";

const router: IRouter = Router();

router.use(healthRouter);
router.use(routingRouter);
router.use(businessesRouter);
router.use(fleetOrganizationsRouter);
router.use(fleetStaffRouter);
router.use(fleetVehiclesRouter);
router.use(fleetZonesRouter);
router.use(fleetRatePlansRouter);
router.use(fleetMaintenanceRouter);
router.use(fleetRidesRouter);
router.use(fleetPartnersRouter);
router.use(fleetBookingsRouter);
router.use(fleetSummaryRouter);
router.use(fleetBillingRouter);

export default router;
