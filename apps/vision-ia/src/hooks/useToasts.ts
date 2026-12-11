import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastMessage } from "../types";

const TOAST_DURATION_MS = 4800;

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (
      type: ToastMessage["type"],
      title: string,
      description?: string,
    ): number => {
      const id = nextIdRef.current++;
      setToasts((current) => [
        ...current.slice(-3),
        { id, type, title, description },
      ]);
      const timer = window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
        timersRef.current.delete(id);
      }, TOAST_DURATION_MS);
      timersRef.current.set(id, timer);
      return id;
    },
    [],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return { toasts, push, dismiss };
}
