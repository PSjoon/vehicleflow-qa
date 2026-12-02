import type { APIRequestContext } from '@playwright/test';
import type {
  Action,
  Command,
  AuditEvent,
  Inspection,
  Scenario,
} from '../../src/services/api';
export const API = 'http://127.0.0.1:3303';
export class VehicleApi {
  constructor(private request: APIRequestContext) {}

  async data<T>(route: string): Promise<T> {
    const response = await this.request.get(API + route);
    const body = await response.json();
    if (!response.ok() || typeof body.message !== 'string' || !body.message)
      throw new Error('Falha de consulta/contrato: ' + route);
    return body.data as T;
  }

  async reset() {
    const response = await this.request.post(API + '/demo/reset', { data: {} });
    if (!response.ok()) throw new Error('Reset da massa falhou.');
  }

  async stream(enabled: boolean) {
    const response = await this.request.get(
      API + '/__test/sse/' + (enabled ? 'on' : 'off'),
    );
    if (!response.ok()) throw new Error('Controle SSE falhou.');
  }

  history = () => this.data<Command[]>('/api/vehicles/vehicle-01/commands');
  inspection = () =>
    this.data<Inspection>('/demo/vehicles/vehicle-01/scenario');
  events = (id: string) =>
    this.data<AuditEvent[]>('/api/commands/' + id + '/events');

  async configure(
    mode: Scenario['mode'],
    executionDelayMs = 350,
    resultDelayMs = 0,
  ) {
    const response = await this.request.put(
      API + '/demo/vehicles/vehicle-01/scenario',
      { data: { mode, executionDelayMs, resultDelayMs } },
    );
    if (!response.ok()) throw new Error('Preparação do cenário falhou.');
  }

  async seedCommand(action: Action = 'LOCK') {
    const response = await this.request.post(
      API + '/api/vehicles/vehicle-01/commands',
      { headers: { 'Idempotency-Key': crypto.randomUUID() }, data: { action } },
    );
    if (response.status() !== 202)
      throw new Error('Preparação do comando falhou.');
    return (await response.json()).data as Command;
  }
}
