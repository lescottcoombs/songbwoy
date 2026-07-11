import { Router, type IRouter } from "express";
import healthRouter from "./health";
import routingRouter from "./routing";
import businessesRouter from "./businesses";

const router: IRouter = Router();

router.use(healthRouter);
router.use(routingRouter);
router.use(businessesRouter);

export default router;
