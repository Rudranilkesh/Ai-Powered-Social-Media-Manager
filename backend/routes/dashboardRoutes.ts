import { Router } from "express";
import { protect } from "../middlewares/auth.middlewares.js";
import { getDashboard } from "../controllers/dashboardController.js";

const dashboardRouter = Router();
dashboardRouter.get("/", protect, getDashboard);
export default dashboardRouter;
