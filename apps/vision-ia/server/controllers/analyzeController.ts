import type { Request, Response } from "express";
import type { AnalysisResponse } from "../../shared/analysis";
import { analyzeObjectImage, analyzeSceneImage } from "../services/openaiService";
import { validateAnalysisRequest } from "../utils/imageValidation";

export async function analyzeImage(req: Request, res: Response): Promise<void> {
  const { kind, image, contextImage, detection, correction } = validateAnalysisRequest(req.body);
  const startedAt = Date.now();

  if (kind === "object") {
    const { analysis, model } = await analyzeObjectImage(
      image.dataUrl,
      detection,
      contextImage?.dataUrl,
      correction,
    );
    const payload: AnalysisResponse = {
      kind: "object",
      analysis,
      meta: { model, elapsedMs: Date.now() - startedAt },
    };
    res.status(200).json(payload);
    return;
  }

  const { analysis, model } = await analyzeSceneImage(image.dataUrl);
  const payload: AnalysisResponse = {
    kind: "scene",
    analysis,
    meta: { model, elapsedMs: Date.now() - startedAt },
  };
  res.status(200).json(payload);
}
