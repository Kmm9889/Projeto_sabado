#!/usr/bin/env node
/**
 * API compartilhada do Instituto Café Solidário.
 *
 * Responsabilidades:
 *  - Guardar as formas criadas no ArquiDesign.
 *  - Entregar essas formas para o ArquiBuild (inclusive em tempo real via SSE).
 *  - Manter a chave secreta do Supabase somente no servidor.
 *
 * Quando SUPABASE_URL e SUPABASE_SECRET_KEY estão configurados, usa a tabela
 * compartilhada `creations` do Supabase (criada por `npm run setup:supabase`).
 * Sem essas variáveis, usa um arquivo local de desenvolvimento
 * (`.data/forms.json`) para que a integração possa ser testada antes das
 * credenciais serem cadastradas. O frontend nunca recebe segredos.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnvFile() {
  const envPath = path.join(repoRoot, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('export ')) line = line.slice(7).trim();
    const separator = line.indexOf('=');
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

const PORT = Number(process.env.SHARED_API_PORT || 3001);
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_SECRET =
  (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SUPABASE_PUBLISHABLE =
  (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
// Tabela única compartilhada entre ArquiDesign e ArquiBuild. O nome pode ser
// sobrescrito por SUPABASE_FORMS_TABLE, mas o padrão acompanha a migração.
const TABLE = (process.env.SUPABASE_FORMS_TABLE || 'creations').trim();
const USE_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_SECRET);

const dataDir = path.join(repoRoot, '.data');
const localFile = path.join(dataDir, 'forms.json');
const clients = new Set();
let lastFingerprint = '';
let refreshTimer = null;

function log(message) {
  console.log(`[shared] ${message}`);
}

function readLocalForms() {
  try {
    if (!fs.existsSync(localFile)) return [];
    const parsed = JSON.parse(fs.readFileSync(localFile, 'utf8'));
    return Array.isArray(parsed) ? parsed : Array.isArray(parsed.forms) ? parsed.forms : [];
  } catch (error) {
    log(`falha ao ler armazenamento local: ${error.message}`);
    return [];
  }
}

function writeLocalForms(forms) {
  fs.mkdirSync(dataDir, { recursive: true });
  const temp = `${localFile}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(forms, null, 2)}\n`, 'utf8');
  fs.renameSync(temp, localFile);
}

function normalizeForm(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('Forma inválida.');
  }
  const rawId = String(input.id || input.formId || '').trim();
  const projectId = String(input.projectId || input.project_id || '').trim();
  let objectId = String(input.objectId || input.object_id || '').trim();
  if (!objectId && rawId) {
    const separator = rawId.indexOf('::');
    objectId = separator >= 0 ? rawId.slice(separator + 2) : rawId;
  }
  if (!objectId) throw new Error('A forma precisa de um id.');
  if (!projectId) throw new Error(`A forma "${objectId}" precisa de projectId.`);

  const geometry = input.geometry ?? input.project ?? null;
  if (!geometry || typeof geometry !== 'object') {
    throw new Error(`A forma "${objectId}" precisa da geometria.`);
  }
  // Aceita tanto { object: {...} } quanto o objeto 3D direto.
  const object = geometry.object && typeof geometry.object === 'object' ? geometry.object : geometry;
  const normalizedGeometry = { object };
  const now = new Date().toISOString();

  return {
    id: `${projectId}::${objectId}`,
    projectId,
    objectId,
    name: String(input.name || object.name || 'Forma sem nome').slice(0, 200),
    kind: String(input.kind || input.shapeType || object.kind || 'primitive').slice(0, 60),
    mode: input.mode === '2d' || input.mode === '3d' ? input.mode : null,
    geometry: normalizedGeometry,
    coordinates: input.coordinates || object.position || { x: 0, y: 0, z: 0 },
    dimensions: input.dimensions || object.scale || { x: 1, y: 1, z: 1 },
    reconstruction: input.reconstruction || {
      primitives: object.primitives || [],
      strokes: object.strokes || [],
    },
    project: input.project && typeof input.project === 'object'
      ? input.project
      : { id: projectId, name: input.projectName || '' },
    thumbnail: typeof input.thumbnail === 'string' ? input.thumbnail : null,
    createdAt: input.createdAt || input.created_at || now,
    updatedAt: input.updatedAt || input.updated_at || now,
  };
}

function fromDatabaseRow(row) {
  const projectId = String(row.project_id || '').trim();
  const objectId = String(row.object_id || '').trim();
  const geometry = row.geometry && typeof row.geometry === 'object' && row.geometry.object
    ? row.geometry
    : { object: row.geometry && typeof row.geometry === 'object' ? row.geometry : {} };
  return {
    id: `${projectId}::${objectId}`,
    projectId,
    objectId,
    name: row.name,
    kind: row.shape_type || geometry.object?.kind || 'primitive',
    mode: row.mode === '2d' || row.mode === '3d' ? row.mode : null,
    geometry,
    coordinates: row.coordinates ?? geometry.object?.position ?? { x: 0, y: 0, z: 0 },
    dimensions: row.dimensions ?? geometry.object?.scale ?? { x: 1, y: 1, z: 1 },
    reconstruction: row.reconstruction ?? {
      primitives: geometry.object?.primitives || [],
      strokes: geometry.object?.strokes || [],
    },
    project: row.project ?? { id: projectId, name: '' },
    thumbnail: row.thumbnail_data_url ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDatabaseRow(form) {
  return {
    project_id: form.projectId,
    object_id: form.objectId,
    name: form.name,
    category: 'ArquiDesign',
    mode: form.mode,
    shape_type: form.kind,
    coordinates: form.coordinates,
    dimensions: form.dimensions,
    geometry: form.geometry,
    reconstruction: form.reconstruction,
    project: form.project,
    thumbnail_data_url: form.thumbnail,
    favorite: false,
    source: 'arquidesign',
    created_at: form.createdAt,
    updated_at: form.updatedAt,
  };
}

async function supabaseRequest(query, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${TABLE}${query}`, {
    ...options,
    headers: {
      apikey: SUPABASE_SECRET,
      Authorization: `Bearer ${SUPABASE_SECRET}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 400);
    throw new Error(`Supabase HTTP ${response.status}: ${detail || response.statusText}`);
  }
  return response;
}

async function listForms() {
  if (!USE_SUPABASE) {
    return readLocalForms().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }
  const response = await supabaseRequest('?select=*&order=updated_at.desc&limit=500');
  const rows = await response.json();
  return Array.isArray(rows) ? rows.map(fromDatabaseRow) : [];
}

async function saveForms(forms) {
  const normalized = forms.map(normalizeForm);
  if (!USE_SUPABASE) {
    const current = readLocalForms();
    const byId = new Map(current.map((form) => [form.id, form]));
    for (const form of normalized) byId.set(form.id, form);
    const next = [...byId.values()].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    writeLocalForms(next);
    return normalized;
  }
  const response = await supabaseRequest('?on_conflict=project_id,object_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(normalized.map(toDatabaseRow)),
  });
  const rows = await response.json();
  return Array.isArray(rows) ? rows.map(fromDatabaseRow) : normalized;
}

async function deleteForm(id) {
  const separator = id.indexOf('::');
  const projectId = separator >= 0 ? id.slice(0, separator) : '';
  const objectId = separator >= 0 ? id.slice(separator + 2) : id;
  if (!USE_SUPABASE) {
    writeLocalForms(readLocalForms().filter((form) => form.id !== id));
    return;
  }
  const filters = [`object_id=eq.${encodeURIComponent(objectId)}`];
  if (projectId) filters.push(`project_id=eq.${encodeURIComponent(projectId)}`);
  await supabaseRequest(`?${filters.join('&')}`, { method: 'DELETE' });
}

function fingerprint(forms) {
  return forms.map((form) => `${form.id}:${form.updatedAt}`).join('|');
}

function sseSend(response, forms) {
  response.write(`event: forms\ndata: ${JSON.stringify({ forms, storage: USE_SUPABASE ? 'supabase' : 'local' })}\n\n`);
}

function broadcast(forms) {
  const current = fingerprint(forms);
  if (current === lastFingerprint) return;
  lastFingerprint = current;
  for (const response of clients) {
    try {
      sseSend(response, forms);
    } catch {
      clients.delete(response);
    }
  }
}

async function refreshAndBroadcast() {
  if (clients.size === 0) return;
  try {
    broadcast(await listForms());
  } catch (error) {
    log(`falha ao atualizar formas: ${error.message}`);
  }
}

function corsHeaders(request) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
  };
  const origin = request.headers.origin;
  if (!origin) return headers;
  try {
    const url = new URL(origin);
    if (['localhost', '127.0.0.1', '::1'].includes(url.hostname)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers.Vary = 'Origin';
    }
  } catch {
    /* origem inválida: não libera */
  }
  return headers;
}

function sendJson(request, response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    ...corsHeaders(request),
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  response.end(body);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > 10 * 1024 * 1024) {
        reject(new Error('Corpo da requisição muito grande.'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('JSON inválido.'));
      }
    });
    request.on('error', reject);
  });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);

  if (request.method === 'OPTIONS') {
    response.writeHead(204, corsHeaders(request));
    response.end();
    return;
  }

  try {
    if (request.method === 'GET' && url.pathname === '/api/health') {
      sendJson(request, response, 200, {
        status: 'ok',
        service: 'instituto-shared-forms',
        storage: USE_SUPABASE ? 'supabase' : 'local',
        supabaseConfigured: Boolean(SUPABASE_URL && SUPABASE_SECRET),
        publishableConfigured: Boolean(SUPABASE_PUBLISHABLE),
        table: TABLE,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/forms') {
      const forms = await listForms();
      sendJson(request, response, 200, { forms, storage: USE_SUPABASE ? 'supabase' : 'local' });
      return;
    }

    if (request.method === 'GET' && url.pathname === '/api/forms/stream') {
      response.writeHead(200, {
        ...corsHeaders(request),
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      response.write(': conectado\n\n');
      clients.add(response);
      listForms()
        .then((forms) => {
          lastFingerprint = fingerprint(forms);
          sseSend(response, forms);
        })
        .catch((error) => {
          response.write(`event: error\ndata: ${JSON.stringify({ message: error.message })}\n\n`);
        });
      request.on('close', () => clients.delete(response));
      return;
    }

    if (request.method === 'POST' && url.pathname === '/api/forms') {
      const body = await readBody(request);
      const input = Array.isArray(body) ? body : Array.isArray(body.forms) ? body.forms : [body.form ?? body];
      if (input.length === 0) {
        sendJson(request, response, 400, { error: 'Nenhuma forma recebida.' });
        return;
      }
      const saved = await saveForms(input);
      const forms = await listForms();
      broadcast(forms);
      sendJson(request, response, 200, {
        saved: saved.length,
        storage: USE_SUPABASE ? 'supabase' : 'local',
        forms: saved,
      });
      return;
    }

    const deleteMatch = url.pathname.match(/^\/api\/forms\/(.+)$/);
    if (request.method === 'DELETE' && deleteMatch) {
      const id = decodeURIComponent(deleteMatch[1]);
      await deleteForm(id);
      broadcast(await listForms());
      sendJson(request, response, 200, { removed: id });
      return;
    }

    sendJson(request, response, 404, { error: 'Rota não encontrada.' });
  } catch (error) {
    log(`erro: ${error.message}`);
    sendJson(request, response, 502, { error: error.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  log(`API de formas em http://localhost:${PORT}`);
  if (USE_SUPABASE) {
    log(`armazenamento: Supabase (${SUPABASE_URL}, tabela "${TABLE}")`);
  } else if (SUPABASE_URL) {
    log('armazenamento local: SUPABASE_SECRET_KEY ausente no .env');
    log('preencha as chaves para usar o Supabase compartilhado.');
  } else {
    log('armazenamento local: Supabase não configurado (.env).');
  }
  refreshTimer = setInterval(refreshAndBroadcast, 2000);
});

function shutdown() {
  if (refreshTimer) clearInterval(refreshTimer);
  for (const client of clients) {
    try {
      client.end();
    } catch {
      /* ignore */
    }
  }
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
