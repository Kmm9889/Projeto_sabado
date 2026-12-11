import { Router } from "express";
import { chat, chatMessages } from "../controllers/chatController";
import { optionalAuth, requireAuth } from "../middleware/auth";
import { chatLimiter } from "../middleware/rateLimits";

const router = Router();

router.get("/:analysisId/messages", requireAuth, chatMessages);
router.post("/", optionalAuth, chatLimiter, chat);

export default router;
