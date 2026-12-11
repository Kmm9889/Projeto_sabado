import { useCallback, useEffect, useRef, useState } from "react";
import {
  addHistoryRecord,
  clearHistory,
  deleteHistoryRecord,
  HISTORY_MAX_RECORDS,
  isHistorySupported,
  listHistory,
} from "../services/historyService";
import {
  clearRemoteHistory,
  deleteRemoteHistory,
  fetchRemoteHistory,
  isCloudHistoryAvailable,
  saveRemoteHistory,
} from "../services/platformService";
import type { HistoryRecord, HistoryRecordInput } from "../types";

interface UseHistoryResult {
  records: HistoryRecord[];
  loading: boolean;
  error: string | null;
  addRecord: (record: HistoryRecordInput) => Promise<HistoryRecord | null>;
  removeRecord: (id: string) => Promise<void>;
  clearAll: () => Promise<void>;
  refresh: () => Promise<void>;
  supported: boolean;
  mode: "cloud" | "local";
}

const RECENT_DUPLICATE_WINDOW_MS = 120_000;

export function useHistory(remoteEnabled: boolean): UseHistoryResult {
  const cloud = remoteEnabled && isCloudHistoryAvailable();
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const recordsRef = useRef<HistoryRecord[]>([]);
  const loadSequence = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applyRecords = useCallback((next: HistoryRecord[]) => {
    recordsRef.current = next;
    if (mountedRef.current) setRecords(next);
  }, []);

  const refresh = useCallback(async () => {
    const sequence = ++loadSequence.current;
    if (mountedRef.current) setLoading(true);

    try {
      const next = cloud ? await fetchRemoteHistory() : await listHistory();
      if (sequence !== loadSequence.current) return;
      applyRecords(next);
      if (mountedRef.current) setError(null);
    } catch (loadError) {
      if (sequence !== loadSequence.current) return;
      if (mountedRef.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Não foi possível carregar o histórico.",
        );
      }
    } finally {
      if (sequence === loadSequence.current && mountedRef.current) {
        setLoading(false);
      }
    }
  }, [applyRecords, cloud]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addRecord = useCallback(
    async (record: HistoryRecordInput): Promise<HistoryRecord | null> => {
      try {
        const recentDuplicate = recordsRef.current.find(
          (current) =>
            current.title === record.title &&
            current.kind === record.kind &&
            Math.abs(current.createdAt - record.createdAt) <
              RECENT_DUPLICATE_WINDOW_MS,
        );
        if (recentDuplicate) {
          return recentDuplicate;
        }

        const saved = cloud
          ? await saveRemoteHistory(record)
          : await addHistoryRecord(record);

        applyRecords([saved, ...recordsRef.current].slice(0, HISTORY_MAX_RECORDS));
        if (mountedRef.current) setError(null);
        return saved;
      } catch (saveError) {
        if (mountedRef.current) {
          setError(
            saveError instanceof Error
              ? saveError.message
              : "Não foi possível salvar a análise.",
          );
        }
        throw saveError;
      }
    },
    [applyRecords, cloud],
  );

  const removeRecord = useCallback(
    async (id: string) => {
      if (cloud) {
        await deleteRemoteHistory(id);
      } else {
        await deleteHistoryRecord(id);
      }
      applyRecords(recordsRef.current.filter((record) => record.id !== id));
    },
    [applyRecords, cloud],
  );

  const clearAll = useCallback(async () => {
    if (cloud) {
      await clearRemoteHistory();
    } else {
      await clearHistory();
    }
    applyRecords([]);
  }, [applyRecords, cloud]);

  return {
    records,
    loading,
    error,
    addRecord,
    removeRecord,
    clearAll,
    refresh,
    supported: cloud || isHistorySupported,
    mode: cloud ? "cloud" : "local",
  };
}
