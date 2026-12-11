import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAiHealth } from "../services/aiService";
import type { AiHealthState } from "../types";

interface UseAiHealthResult {
  health: AiHealthState;
  check: () => Promise<AiHealthState>;
}

export function useAiHealth(): UseAiHealthResult {
  const [health, setHealth] = useState<AiHealthState>({
    status: "checking",
    model: null,
    checkedAt: null,
  });
  const mountedRef = useRef(true);
  const checkIdRef = useRef(0);

  const check = useCallback(async (): Promise<AiHealthState> => {
    const checkId = checkIdRef.current + 1;
    checkIdRef.current = checkId;

    setHealth((current) => ({
      status: "checking",
      model: current.model,
      checkedAt: current.checkedAt,
    }));

    try {
      const response = await fetchAiHealth();
      const next: AiHealthState = response.ai.configured
        ? {
            status: "configured",
            model: response.ai.model,
            checkedAt: Date.now(),
          }
        : {
            status: "not_configured",
            model: response.ai.model,
            checkedAt: Date.now(),
          };

      if (mountedRef.current && checkId === checkIdRef.current) {
        setHealth(next);
      }
      return next;
    } catch (error) {
      const next: AiHealthState = {
        status: "offline",
        model: null,
        checkedAt: Date.now(),
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível contatar o servidor de IA.",
      };
      if (mountedRef.current && checkId === checkIdRef.current) {
        setHealth(next);
      }
      return next;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void check();
    return () => {
      mountedRef.current = false;
    };
  }, [check]);

  return { health, check };
}
