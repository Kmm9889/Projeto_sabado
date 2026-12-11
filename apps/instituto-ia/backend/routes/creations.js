import { Router } from 'express';

import {
  deleteCreation,
  getSupabaseCreationsConfig,
  listCreations,
  syncProject,
  upsertCreations,
} from '../services/supabaseCreations.js';

const router = Router();

function sendError(res, error) {
  const status = Number(error?.status) || 500;
  const message = status >= 500 && status !== 503
    ? 'Não foi possível concluir a operação no Supabase.'
    : error?.message || 'Falha na operação com o Supabase.';
  return res.status(status).json({ error: { code: error?.code || 'supabase_error', message } });
}

router.get('/health', (req, res) => {
  const config = getSupabaseCreationsConfig();
  res.json({
    status: config.configured ? 'ok' : 'unconfigured',
    configured: config.configured,
    realtimeConfigured: config.realtimeConfigured,
  });
});

router.get('/', async (req, res) => {
  try {
    const rows = await listCreations({ since: req.query.since, limit: req.query.limit });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, rows });
  } catch (error) {
    sendError(res, error);
  }
});

router.post('/', async (req, res) => {
  try {
    const rows = await upsertCreations(req.body?.rows ?? req.body);
    res.json({ ok: true, rows });
  } catch (error) {
    sendError(res, error);
  }
});

router.post('/sync', async (req, res) => {
  try {
    const result = await syncProject({
      projectId: req.body?.projectId,
      rows: req.body?.rows ?? [],
      prune: req.body?.prune !== false,
    });
    res.json(result);
  } catch (error) {
    sendError(res, error);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const result = await deleteCreation(req.params.id);
    res.json(result);
  } catch (error) {
    sendError(res, error);
  }
});

export default router;
