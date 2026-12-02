import { z } from 'zod';
export const API = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:3001';

export const commandSchema = z.object({
  id: z.string(),
  vehicleId: z.string(),
  action: z.enum(['LOCK', 'UNLOCK']),
  status: z.enum(['PENDING', 'CONFIRMED', 'FAILED', 'EXPIRED']),
  createdAt: z.string(),
  expiresAt: z.string(),
  completedAt: z.string().nullable(),
  failureCode: z.string().nullable(),
  scenarioVersion: z.number(),
});

export const appliedScenarioSchema = z.object({
  mode: z.enum(['normal', 'offline', 'delay', 'failure']),
  executionDelayMs: z.number(),
  resultDelayMs: z.number(),
  scenarioVersion: z.number(),
});

export const snapshotSchema = z.object({
  scenario: appliedScenarioSchema,
  message: z.string().min(1),
  streamEpoch: z.string(),
  revision: z.number(),
  occurredAt: z.string(),
  vehicle: z.object({
    id: z.string(),
    name: z.string(),
    connectionStatus: z.enum(['ONLINE', 'OFFLINE']),
    knownDoorState: z.enum(['LOCKED', 'UNLOCKED', 'UNKNOWN']),
    lastConfirmedAt: z.string().nullable(),
  }),
  commands: z.array(commandSchema),
});

export type Snapshot = z.infer<typeof snapshotSchema>;
export type Command = z.infer<typeof commandSchema>;
export type Action = Command['action'];
export interface Scenario {
  mode: 'normal' | 'offline' | 'delay' | 'failure';
  executionDelayMs: number;
  resultDelayMs: number;
  scenarioVersion?: number;
}
export interface Inspection extends Scenario {
  doorState: string;
  receivedCount: number;
  executionAttemptCount: number;
  executionCount: number;
  pendingTasks: number;
}
export interface AuditEvent {
  id: string;
  commandId: string;
  type: string;
  occurredAt: string;
  details: Record<string, unknown>;
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function request<T>(
  route: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(API + route, {
    ...init,
    signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const body = await response.json();
  if (!response.ok)
    throw new HttpError(
      response.status,
      body.message ?? 'Não foi possível completar a solicitação.',
    );
  const envelope = z
    .object({ message: z.string().min(1), data: z.unknown() })
    .parse(body);
  return envelope.data as T;
}
