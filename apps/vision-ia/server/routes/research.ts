import { Router } from "express";
import { research } from "../controllers/researchController";
import { optionalAuth } from "../middleware/auth";
import { researchLimiter } from "../middleware/rateLimits";

const router = Router();

router.post("/", optionalAuth, researchLimiter, research);

export default router;
