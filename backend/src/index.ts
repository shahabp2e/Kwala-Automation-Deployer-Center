import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { initDb, queryHistory, getDeploymentWithLogs, getStats, getLastDeploymentPerFile, getClient } from './db';
import { logEmitter, LogEntry } from './logEmitter';
import { workflowState, WorkflowStatus } from './workflowState';
import { deployWorkflow, getWorkflowFiles, getWalletInfo, YAML_DIR } from './deployService';
import logger from './logger';

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, YAML_DIR),
    filename:    (_req,  file, cb) => cb(null, file.originalname),
  }),
  fileFilter: (_req, file, cb) => {
    const name = file.originalname.toLowerCase();
    if (name.endsWith('.yaml') || name.endsWith('.yml')) cb(null, true);
    else cb(new Error('Only .yaml / .yml files are allowed'));
  },
  limits: { fileSize: 512 * 1024 },
});

const app  = express();
const PORT = parseInt(process.env.PORT || '3001', 10);
let server: ReturnType<typeof app.listen>;

app.use(cors());
app.use(express.json());

// ── Health ───────────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), db: 'sqlite' });
});

// ── Workflows ────────────────────────────────────────────────────────────────
app.get('/workflows', async (_req, res) => {
  try {
    const [files, wallet] = await Promise.all([getWorkflowFiles(), getWalletInfo()]);
    const workflows = files.map(filename => {
      const state = workflowState.get(filename);
      return state ?? { filename, name: filename.replace(/\.(yaml|yml)$/i, ''), status: 'idle' };
    });
    res.json({ workflows, wallet });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// ── Deploy single ────────────────────────────────────────────────────────────
app.post('/deploy', async (req, res) => {
  const { filename } = req.body as { filename?: string };
  if (!filename) return res.status(400).json({ error: 'filename required' });

  const current = workflowState.get(filename);
  if (current?.status === 'verifying' || current?.status === 'deploying') {
    return res.status(409).json({ error: 'Already deploying' });
  }

  deployWorkflow(filename).catch(err => logger.error('deployWorkflow error', { err }));
  res.json({ started: true, filename });
});

// ── Deploy all ───────────────────────────────────────────────────────────────
app.post('/deploy-all', async (_req, res) => {
  const files   = await getWorkflowFiles();
  const pending = files.filter(f => {
    const s = workflowState.get(f)?.status;
    return s !== 'verifying' && s !== 'deploying';
  });
  if (pending.length === 0) {
    return res.status(409).json({ error: 'All workflows already deploying' });
  }

  logEmitter.emit('log', {
    timestamp: new Date().toISOString(), level: 'info',
    message: `═══ Deploy All started: ${pending.length} workflows ═══`,
  } as LogEntry);

  (async () => {
    let ok = 0, fail = 0;
    for (const file of pending) {
      await deployWorkflow(file);
      workflowState.get(file)?.status === 'deployed' ? ok++ : fail++;
      if (pending.indexOf(file) < pending.length - 1) {
        await new Promise(r => setTimeout(r, 1500));
      }
    }
    logEmitter.emit('log', {
      timestamp: new Date().toISOString(), level: 'success',
      message: `═══ Deploy All complete — ✓ ${ok} deployed, ✗ ${fail} failed ═══`,
    } as LogEntry);
  })().catch(err => logger.error('deploy-all error', { err }));

  res.json({ started: true, total: pending.length });
});

// ── History ──────────────────────────────────────────────────────────────────
app.get('/history', async (req, res) => {
  const page   = Math.max(1, parseInt(req.query.page  as string || '1',  10));
  const limit  = Math.min(100, parseInt(req.query.limit as string || '20', 10));
  const status = req.query.status as string | undefined;
  const search = req.query.search as string | undefined;

  const { rows, total } = await queryHistory({ page, limit, status, search });
  res.json({ deployments: rows, total, page, limit });
});

// ── Deployment detail + logs ─────────────────────────────────────────────────
app.get('/history/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' });

  const result = await getDeploymentWithLogs(id);
  if (!result) return res.status(404).json({ error: 'Not found' });
  res.json(result);
});

// ── Stats ────────────────────────────────────────────────────────────────────
app.get('/stats', async (_req, res) => {
  const stats = await getStats();
  res.json(stats);
});

// ── SSE Logs ─────────────────────────────────────────────────────────────────
app.get('/logs', (req, res) => {
  res.setHeader('Content-Type',       'text/event-stream');
  res.setHeader('Cache-Control',      'no-cache, no-transform');
  res.setHeader('Connection',         'keep-alive');
  res.setHeader('X-Accel-Buffering',  'no');
  res.flushHeaders();

  const send = (entry: LogEntry) => res.write(`data: ${JSON.stringify(entry)}\n\n`);
  logEmitter.on('log', send);
  const hb = setInterval(() => res.write(': heartbeat\n\n'), 20_000);

  req.on('close', () => {
    logEmitter.off('log', send);
    clearInterval(hb);
  });
});

// ── Get raw YAML content ─────────────────────────────────────────────────────
app.get('/workflows/:filename/yaml', (req, res) => {
  const { filename } = req.params;
  if (/[/\\]|\.\./.test(filename)) return res.status(400).json({ error: 'Invalid filename' });
  const filepath = path.join(YAML_DIR, filename);
  try {
    const content = fs.readFileSync(filepath, 'utf-8');
    res.type('text/plain').send(content);
  } catch {
    res.status(404).json({ error: 'File not found' });
  }
});

// ── Upload YAML ──────────────────────────────────────────────────────────────
app.post('/upload-yaml', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({ filename: req.file.filename, size: req.file.size });
});

// ── Delete workflow ───────────────────────────────────────────────────────────
app.delete('/workflows/:filename', (req, res) => {
  const { filename } = req.params;
  if (/[/\\]|\.\./.test(filename)) return res.status(400).json({ error: 'Invalid filename' });
  const filepath = path.join(YAML_DIR, filename);
  try {
    fs.unlinkSync(filepath);
    workflowState.delete(filename);
    res.json({ deleted: true });
  } catch {
    res.status(404).json({ error: 'File not found' });
  }
});

// ── Start ────────────────────────────────────────────────────────────────────
async function start() {
  await initDb();

  // Seed in-memory workflowState from DB so stat cards survive backend restarts.
  // Incomplete statuses (verifying/deploying) become 'failed' — they never finished.
  const lastStatuses = await getLastDeploymentPerFile();
  for (const [filename, { status, txHash, error, workflowName }] of lastStatuses) {
    const safeStatus = (status === 'deployed' || status === 'failed') ? status : 'failed';
    workflowState.set(filename, { filename, name: workflowName, status: safeStatus as WorkflowStatus, txHash, error });
  }
  logger.info(`Hydrated workflowState: ${lastStatuses.size} workflow(s) restored from DB`);

  server = app.listen(PORT, () => logger.info(`Kwala backend → http://localhost:${PORT}`));
}

function shutdown(signal: string) {
  logger.info(`${signal} received — shutting down gracefully…`);
  server.close(() => {
    logger.info('HTTP server closed');
    const db = getClient();
    db.close();
    logger.info('DB connection closed');
    process.exit(0);
  });
  // Force exit if drain takes too long
  setTimeout(() => { logger.warn('Forced exit after 10s'); process.exit(1); }, 10_000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

start();
