/**
 * Acesso server-side à tabela pública `creations` do Supabase compartilhado.
 *
 * A chave secreta (service role) fica somente aqui, no backend. O frontend
 * (ArquiDesign/ArquiBuild) fala com este serviço via /shared/creations.
 */

const TABLE = 'creations';
const DEFAULT_LIMIT = 500;

export class SupabaseCreationsError extends Error {
  constructor(message, status = 502, details = null) {
    super(message);
    this.name = 'SupabaseCreationsError';
    this.status = status;
    this.details = details;
  }
}

export function getSupabaseCreationsConfig() {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const secret = process.env.SUPABASE_SECRET_KEY || '';
  const publishable = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
  return {
    url,
    configured: Boolean(url && secret),
    realtimeConfigured: Boolean(url && publishable),
  };
}

function requireConfig() {
  const config = getSupabaseCreationsConfig();
  if (!config.configured) {
    throw new SupabaseCreationsError(
      'Supabase não configurado no backend. Defina SUPABASE_URL e SUPABASE_SECRET_KEY no .env da raiz.',
      503
    );
  }
  return config;
}

async function request(pathname, options = {}) {
  const config = requireConfig();
  const headers = {
    apikey: process.env.SUPABASE_SECRET_KEY,
    Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY}`,
    'User-Agent': 'instituto-ia-backend/1.0',
    ...(options.headers || {}),
  };

  const response = await fetch(`${config.url}${pathname}`, { ...options, headers });
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    const message =
      (body && (body.message || body.error_description || body.error)) ||
      `Supabase respondeu HTTP ${response.status}`;
    throw new SupabaseCreationsError(String(message), response.status);
  }

  return body;
}

function encodeFilter(value) {
  return encodeURIComponent(String(value));
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normalizeRow(row, projectIdFallback = '') {
  const projectId = String(row.project_id || projectIdFallback || '').trim();
  if (!projectId) throw new SupabaseCreationsError('Cada criação precisa de project_id.', 400);

  const objectId = String(row.object_id ?? '').trim();
  const name = String(row.name || 'Forma sem nome').trim().slice(0, 200);

  return {
    project_id: projectId,
    object_id: objectId,
    name,
    description: row.description ? String(row.description).slice(0, 2000) : null,
    category: row.category ? String(row.category).slice(0, 120) : null,
    mode: row.mode === '2d' || row.mode === '3d' ? row.mode : null,
    shape_type: row.shape_type ? String(row.shape_type).slice(0, 80) : 'project',
    coordinates: asObject(row.coordinates),
    dimensions: asObject(row.dimensions),
    geometry: asObject(row.geometry),
    reconstruction: asObject(row.reconstruction),
    project: asObject(row.project),
    thumbnail_data_url:
      typeof row.thumbnail_data_url === 'string' && row.thumbnail_data_url.length < 2_000_000
        ? row.thumbnail_data_url
        : null,
    favorite: Boolean(row.favorite),
    source: 'arquidesign',
    updated_at: new Date().toISOString(),
  };
}

export async function listCreations({ since = null, limit = DEFAULT_LIMIT } = {}) {
  const safeLimit = Math.max(1, Math.min(1000, Number(limit) || DEFAULT_LIMIT));
  const filters = [`select=*`, `order=updated_at.desc`, `limit=${safeLimit}`];
  if (since) filters.push(`updated_at=gt.${encodeFilter(since)}`);
  return (await request(`/rest/v1/${TABLE}?${filters.join('&')}`)) || [];
}

export async function upsertCreations(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const normalized = rows.map((row) => normalizeRow(row));
  return (
    (await request(`/rest/v1/${TABLE}?on_conflict=project_id,object_id`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(normalized),
    })) || []
  );
}

export async function syncProject({ projectId, rows = [], prune = true }) {
  const cleanProjectId = String(projectId || '').trim();
  if (!cleanProjectId) throw new SupabaseCreationsError('projectId é obrigatório.', 400);

  const normalized = (Array.isArray(rows) ? rows : []).map((row) =>
    normalizeRow({ ...row, project_id: cleanProjectId })
  );
  const saved = await upsertCreations(normalized);

  let deleted = 0;
  if (prune) {
    const existing = await request(
      `/rest/v1/${TABLE}?select=id,object_id&project_id=eq.${encodeFilter(cleanProjectId)}`
    );
    const keep = new Set(normalized.map((row) => row.object_id));
    const stale = (existing || []).filter((row) => !keep.has(String(row.object_id ?? '')));
    if (stale.length > 0) {
      const ids = stale.map((row) => encodeFilter(row.id)).join(',');
      await request(`/rest/v1/${TABLE}?id=in.(${ids})`, { method: 'DELETE' });
      deleted = stale.length;
    }
  }

  return { ok: true, saved: saved.length, deleted };
}

export async function deleteCreation(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new SupabaseCreationsError('id é obrigatório.', 400);
  await request(`/rest/v1/${TABLE}?id=eq.${encodeFilter(cleanId)}`, { method: 'DELETE' });
  return { ok: true };
}
