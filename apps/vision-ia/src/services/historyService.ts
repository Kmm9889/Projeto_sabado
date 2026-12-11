import type { HistoryRecord, HistoryRecordInput } from "../types";

const DB_NAME = "visual-ai";
const DB_VERSION = 1;
const STORE_NAME = "analyses";
const CREATED_AT_INDEX = "createdAt";
const MAX_RECORDS = 40;

export const isHistorySupported = typeof indexedDB !== "undefined";

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (!isHistorySupported) {
    return Promise.reject(
      new Error("O armazenamento local não está disponível neste navegador."),
    );
  }

  if (databasePromise) {
    return databasePromise;
  }

  const promise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true,
        });
        store.createIndex(CREATED_AT_INDEX, "createdAt", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Não foi possível abrir o histórico."));
    request.onblocked = () =>
      reject(new Error("O histórico está bloqueado por outra aba. Feche-a e tente novamente."));
  }).catch((error) => {
    databasePromise = null;
    throw error;
  });

  databasePromise = promise;
  return promise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Falha ao acessar o histórico."));
  });
}

export async function listHistory(): Promise<HistoryRecord[]> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readonly");
  const store = transaction.objectStore(STORE_NAME);
  const records = await requestToPromise(
    store.getAll() as IDBRequest<Array<HistoryRecord & { id: number | string }>>,
  );
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Falha ao ler o histórico."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Leitura do histórico cancelada."));
  });
  return records
    .map((record) => ({ ...record, id: String(record.id), remote: false }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

async function pruneRecords(database: IDBDatabase): Promise<void> {
  const records = await listHistory();
  if (records.length <= MAX_RECORDS) return;

  const stale = records.slice(MAX_RECORDS);
  if (stale.length === 0) return;

  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  for (const record of stale) {
    store.delete(Number(record.id));
  }

  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Falha ao organizar o histórico."));
  });
}

export async function addHistoryRecord(
  record: HistoryRecordInput,
): Promise<HistoryRecord> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  const id = await requestToPromise(store.add(record) as IDBRequest<number>);

  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Falha ao salvar o histórico."));
  });

  await pruneRecords(database).catch((error) => {
    console.warn("[history] Falha ao remover registros antigos:", error);
  });

  return { ...record, id: String(id), remote: false } as HistoryRecord;
}

function toLocalId(id: string): number {
  const numeric = Number(id);
  if (!Number.isInteger(numeric) || numeric <= 0) {
    throw new Error("Este registro pertence ao histórico em nuvem e não pode ser editado localmente.");
  }
  return numeric;
}

export async function updateHistoryRecord(
  id: string,
  record: HistoryRecordInput,
): Promise<HistoryRecord> {
  const localId = toLocalId(id);
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  await requestToPromise(store.put({ ...record, id: localId }));

  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Falha ao atualizar o histórico."));
  });

  return { ...record, id, remote: false } as HistoryRecord;
}

export async function deleteHistoryRecord(id: string): Promise<void> {
  const localId = toLocalId(id);
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  await requestToPromise(store.delete(localId));

  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Falha ao excluir o registro."));
  });
}

export async function clearHistory(): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  await requestToPromise(store.clear());

  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Falha ao limpar o histórico."));
  });
}

export const HISTORY_MAX_RECORDS = MAX_RECORDS;
