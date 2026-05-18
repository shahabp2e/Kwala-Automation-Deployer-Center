export type WorkflowStatus = 'idle' | 'verifying' | 'deploying' | 'deployed' | 'failed';

export interface WorkflowInfo {
  filename: string;
  name: string;
  status: WorkflowStatus;
  txHash?: string;
  error?: string;
  deploymentId?: number;
}

export type LogLevel = 'info' | 'success' | 'error' | 'warning';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  workflow?: string;
  deploymentId?: number;
}

export interface Deployment {
  id: number;
  filename: string;
  workflow_name: string;
  status: WorkflowStatus;
  tx_hash: string | null;
  error: string | null;
  started_at: string;
  completed_at: string | null;
  duration_ms: number | null;
}

export interface DeployLog {
  id: number;
  deployment_id: number;
  level: LogLevel;
  message: string;
  workflow: string | null;
  created_at: string;
}

export interface Stats {
  summary: {
    total: number;
    deployed: number;
    failed: number;
    active: number;
    avg_duration_ms: number | null;
    today: number;
  };
  chart: Array<{ day: string; total: number; deployed: number; failed: number }>;
  recent: Deployment[];
}
