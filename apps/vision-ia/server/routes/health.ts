import type { HealthResponse } from "../../shared/analysis";
import {
  config,
  isAiConfigured,
  isSearchConfigured,
  isSearchProviderSupported,
  isSupabaseConfigured,
} from "../config";
import { Router } from "express";

const router = Router();

router.get("/", (_req, res) => {
  const search = isSearchConfigured() && isSearchProviderSupported();
  const payload: HealthResponse = {
    ok: true,
    version: config.version,
    ai: {
      configured: isAiConfigured(),
      provider: config.aiProvider,
      model: config.openaiModel,
    },
    detector: {
      local: true,
      model: "EfficientDet-Lite0 (COCO)",
      classes: 80,
    },
    features: {
      supabase: isSupabaseConfigured(),
      storage: isSupabaseConfigured(),
      search,
      searchProvider: search ? config.searchProvider : "nao_configurado",
      chat: isAiConfigured(),
    },
    timestamp: new Date().toISOString(),
  };

  res.setHeader("Cache-Control", "no-store");
  res.json(payload);
});

export default router;
