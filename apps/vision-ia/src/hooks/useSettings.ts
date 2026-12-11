import { useCallback, useEffect, useState } from "react";
import {
  CONFIDENCE_THRESHOLD_DEFAULT,
  CONFIDENCE_THRESHOLD_MAX,
  CONFIDENCE_THRESHOLD_MIN,
} from "../data/cocoLabels";
import type { Settings } from "../types";

const SETTINGS_KEY = "visual-ai.settings.v1";

export const DEFAULT_SETTINGS: Settings = {
  autoAnalyze: true,
  saveHistory: true,
  confidenceThreshold: CONFIDENCE_THRESHOLD_DEFAULT,
  showBoxes: true,
};

function clampThreshold(value: number): number {
  return Math.min(
    CONFIDENCE_THRESHOLD_MAX,
    Math.max(CONFIDENCE_THRESHOLD_MIN, value),
  );
}

function sanitizeSettings(value: unknown): Settings {
  if (typeof value !== "object" || value === null) {
    return DEFAULT_SETTINGS;
  }

  const raw = value as Record<string, unknown>;
  return {
    autoAnalyze:
      typeof raw.autoAnalyze === "boolean" ? raw.autoAnalyze : DEFAULT_SETTINGS.autoAnalyze,
    saveHistory:
      typeof raw.saveHistory === "boolean" ? raw.saveHistory : DEFAULT_SETTINGS.saveHistory,
    confidenceThreshold:
      typeof raw.confidenceThreshold === "number" &&
      Number.isFinite(raw.confidenceThreshold)
        ? clampThreshold(raw.confidenceThreshold)
        : DEFAULT_SETTINGS.confidenceThreshold,
    showBoxes:
      typeof raw.showBoxes === "boolean" ? raw.showBoxes : DEFAULT_SETTINGS.showBoxes,
  };
}

function loadSettings(): Settings {
  try {
    const stored = localStorage.getItem(SETTINGS_KEY);
    if (!stored) return DEFAULT_SETTINGS;
    return sanitizeSettings(JSON.parse(stored));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface UseSettingsResult {
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  resetSettings: () => void;
}

export function useSettings(): UseSettingsResult {
  const [settings, setSettings] = useState<Settings>(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Armazenamento pode estar indisponível em modo privado.
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => {
      const next = sanitizeSettings({ ...current, ...patch });
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return { settings, updateSettings, resetSettings };
}
