import { EventEmitter } from 'events';

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'success' | 'error' | 'warning';
  message: string;
  workflow?: string;
  deploymentId?: number;
}

class LogEmitter extends EventEmitter {}
export const logEmitter = new LogEmitter();
logEmitter.setMaxListeners(100);
