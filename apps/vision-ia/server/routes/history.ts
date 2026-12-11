import { Router } from "express";
import {
  clearAnalyses,
  createAnalysis,
  deleteAnalysis,
  getAnalysis,
  listAnalyses,
} from "../controllers/historyController";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.use(requireAuth);

router.get("/", listAnalyses);
router.post("/", createAnalysis);
router.delete("/", clearAnalyses);
router.get("/:id", getAnalysis);
router.delete("/:id", deleteAnalysis);

export default router;
