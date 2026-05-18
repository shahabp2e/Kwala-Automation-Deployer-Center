import { createClient, type Client, type Row } from '@libsql/client';
import path from 'path';
import fs from 'fs';
import logger from './logger';

const DB_DIR  = path.resolve(path.join(__dirname, '..', '..', 'data'));
const DB_PATH = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(DB_DIR, 'kwala.db');

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

// libsql file URL (forward slashes on Windows too)
const DB_URL = `file:${DB_PATH.replace(/\\/g, '/')}`;

let _client: Client;

export function getClient(): Client {
  if (!_client) _client = createClient({ url: DB_URL });
  return _client;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS deployments (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    filename      TEXT    NOT NULL,
    workflow_name TEXT    NOT NULL,
    status        TEXT    NOT NULL,
    tx_hash       TEXT,
    error         TEXT,
    started_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    completed_at  TEXT,
    duration_ms   INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS deploy_logs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    deployment_id INTEGER NOT NULL REFERENCES deployments(id),
    level         TEXT    NOT NULL,
    message       TEXT    NOT NULL,
    workflow      TEXT,
    created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_dep_filename   ON deployments(filename)`,
  `CREATE INDEX IF NOT EXISTS idx_dep_started_at ON deployments(started_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_dep_status     ON deployments(status)`,
  `CREATE INDEX IF NOT EXISTS idx_log_dep_id     ON deploy_logs(deployment_id)`,
];

export async function initDb(): Promise<void> {
  const db = getClient();
  for (const sql of SCHEMA_STATEMENTS) {
    await db.execute(sql);
  }
  logger.info(`SQLite ready: ${DB_PATH}`);
}

export async function createDeployment(filename: string, workflowName: string): Promise<number> {
  const db  = getClient();
  const res = await db.execute({
    sql:  `INSERT INTO deployments (filename, workflow_name, status) VALUES (?, ?, 'verifying')`,
    args: [filename, workflowName],
  });
  const id = Number(res.lastInsertRowid);
  if (!id || isNaN(id)) throw new Error(`DB insert returned invalid rowid: ${String(res.lastInsertRowid)}`);
  return id;
}

export async function updateDeployment(id: number, fields: {
  status: string; txHash?: string; error?: string;
  completedAt?: Date; durationMs?: number; workflowName?: string;
}): Promise<void> {
  const db = getClient();
  await db.execute({
    sql: `UPDATE deployments
          SET status=?, tx_hash=?, error=?, completed_at=?, duration_ms=?,
              workflow_name=COALESCE(?, workflow_name)
          WHERE id=?`,
    args: [
      fields.status,
      fields.txHash     ?? null,
      fields.error      ?? null,
      fields.completedAt ? fields.completedAt.toISOString() : null,
      fields.durationMs  ?? null,
      fields.workflowName ?? null,
      id,
    ],
  });
}

export async function saveLog(deploymentId: number, level: string, message: string, workflow?: string): Promise<void> {
  const db = getClient();
  await db.execute({
    sql:  `INSERT INTO deploy_logs (deployment_id, level, message, workflow) VALUES (?, ?, ?, ?)`,
    args: [deploymentId, level, message, workflow ?? null],
  });
}

// ── Query helpers ─────────────────────────────────────────────────────────────

function rowToObj(row: Row): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row));
}

export async function queryHistory(opts: {
  page: number; limit: number; status?: string; search?: string;
}): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  const { page, limit, status, search } = opts;
  const offset = (page - 1) * limit;
  const db = getClient();

  const conditions: string[]              = [];
  const params:     (string | number | null)[] = [];

  if (status && status !== 'all') { conditions.push('status = ?');                                  params.push(status); }
  if (search)                      { conditions.push('(filename LIKE ? OR workflow_name LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [rowsRes, countRes] = await Promise.all([
    db.execute({ sql: `SELECT * FROM deployments ${where} ORDER BY started_at DESC LIMIT ? OFFSET ?`, args: [...params, limit, offset] }),
    db.execute({ sql: `SELECT COUNT(*) AS c FROM deployments ${where}`, args: [...params] }),
  ]);

  return {
    rows:  rowsRes.rows.map(rowToObj),
    total: Number((rowToObj(countRes.rows[0])).c),
  };
}

export async function getDeploymentWithLogs(id: number): Promise<{ deployment: Record<string, unknown>; logs: Record<string, unknown>[] } | null> {
  const db = getClient();
  const [depRes, logsRes] = await Promise.all([
    db.execute({ sql: 'SELECT * FROM deployments WHERE id = ?', args: [id] }),
    db.execute({ sql: 'SELECT * FROM deploy_logs WHERE deployment_id = ? ORDER BY created_at ASC', args: [id] }),
  ]);
  if (!depRes.rows.length) return null;
  return {
    deployment: rowToObj(depRes.rows[0]),
    logs:       logsRes.rows.map(rowToObj),
  };
}

export async function getLastDeploymentPerFile(): Promise<Map<string, { status: string; txHash?: string; error?: string; workflowName: string }>> {
  const db  = getClient();
  const res = await db.execute(`
    SELECT filename, workflow_name, status, tx_hash, error
    FROM   deployments
    WHERE  id IN (SELECT MAX(id) FROM deployments GROUP BY filename)
  `);
  const map = new Map<string, { status: string; txHash?: string; error?: string; workflowName: string }>();
  for (const row of res.rows) {
    const r = rowToObj(row);
    map.set(r.filename as string, {
      status:       r.status       as string,
      txHash:       (r.tx_hash  as string | null) ?? undefined,
      error:        (r.error    as string | null) ?? undefined,
      workflowName: r.workflow_name as string,
    });
  }
  return map;
}

export async function getStats(): Promise<{ summary: Record<string, unknown>; chart: Record<string, unknown>[]; recent: Record<string, unknown>[] }> {
  const db = getClient();
  const [sumRes, chartRes, recentRes] = await Promise.all([
    db.execute(`
      SELECT
        COUNT(*)                                                                                        AS total,
        COALESCE(SUM(CASE WHEN status='deployed'               THEN 1 ELSE 0 END), 0)                  AS deployed,
        COALESCE(SUM(CASE WHEN status='failed'                 THEN 1 ELSE 0 END), 0)                  AS failed,
        COALESCE(SUM(CASE WHEN status IN ('verifying','deploying') THEN 1 ELSE 0 END), 0)              AS active,
        COALESCE(CAST(AVG(CASE WHEN status='deployed' THEN duration_ms END) AS INTEGER), 0)            AS avg_duration_ms,
        COALESCE(SUM(CASE WHEN started_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day') THEN 1 ELSE 0 END), 0) AS today
      FROM deployments
    `),
    db.execute(`
      SELECT substr(started_at,1,10) AS day,
             COUNT(*)                                              AS total,
             SUM(CASE WHEN status='deployed' THEN 1 ELSE 0 END)   AS deployed,
             SUM(CASE WHEN status='failed'   THEN 1 ELSE 0 END)   AS failed
      FROM deployments
      WHERE started_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')
      GROUP BY substr(started_at,1,10)
      ORDER BY day ASC
    `),
    db.execute(`SELECT * FROM deployments ORDER BY started_at DESC LIMIT 5`),
  ]);

  return {
    summary: rowToObj(sumRes.rows[0]),
    chart:   chartRes.rows.map(rowToObj),
    recent:  recentRes.rows.map(rowToObj),
  };
}
