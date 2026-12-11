import { Router } from "express";
import { analyzeImage } from "../controllers/analyzeController";
import { analyzeLimiter } from "../middleware/rateLimits";

const router = Router();

router.post("/", analyzeLimiter, analyzeImage);

export default router;
