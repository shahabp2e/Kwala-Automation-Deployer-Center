export type WorkflowStatus = 'idle' | 'verifying' | 'deploying' | 'deployed' | 'failed';

export interface WorkflowState {
  filename: string;
  name: string;
  status: WorkflowStatus;
  txHash?: string;
  error?: string;
  deploymentId?: number;
  startedAt?: number;
}

export const workflowState = new Map<string, WorkflowState>();
