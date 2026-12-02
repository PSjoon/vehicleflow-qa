import { useEffect, useState } from 'react';
import {
  Activity,
  CarFront,
  ChevronRight,
  CircleHelp,
  FlaskConical,
  History,
  LockKeyhole,
  Radio,
  RotateCcw,
  ShieldCheck,
  Unplug,
  UnlockKeyhole,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useVehicle } from './services/useVehicle';
import {
  request,
  HttpError,
  type Action,
  type AuditEvent,
  type Inspection,
  type Scenario,
  type Command,
} from './services/api';
import { Vehicle } from './components/Vehicle';
import { Toast } from './components/Toast';

const statusLabel = {
  PENDING: 'Aguardando confirmação',
  CONFIRMED: 'Comando confirmado',
  FAILED: 'Não foi possível executar',
  EXPIRED: 'Veículo não confirmou no prazo',
};
const modeLabel = {
  normal: 'Operação normal',
  offline: 'Veículo offline',
  delay: 'Resposta com atraso',
  failure: 'Falha de execução',
};
const time = (value: string | null) =>
  value ? new Date(value).toLocaleTimeString('pt-BR') : 'Sem confirmação';

export default function App() {
  const { snapshot, connected } = useVehicle();
  const [tab, setTab] = useState('dashboard');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [uncertain, setUncertain] = useState<{
    key: string;
    action: Action;
  } | null>(null);

  const [scenario, setScenario] = useState<Scenario>({
    mode: 'normal',
    executionDelayMs: 350,
    resultDelayMs: 0,
  });

  const appliedScenario = snapshot?.scenario;
  const applied = appliedScenario
    ? modeLabel[appliedScenario.mode]
    : 'Aguardando configuração';
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [selected, setSelected] = useState('');
  const vehicle = snapshot?.vehicle;
  const commands = snapshot?.commands ?? [];
  const current = commands[0];
  const pending = commands.some((c) => c.status === 'PENDING');
  const locked = vehicle?.knownDoorState === 'LOCKED';

  const offline = vehicle?.connectionStatus === 'OFFLINE';
  const disabled = !connected || busy || pending || !!uncertain || offline;

  useEffect(() => {
    if (!snapshot?.scenario) return;

    setScenario({
      mode: snapshot.scenario.mode,
      executionDelayMs: snapshot.scenario.executionDelayMs,
      resultDelayMs: snapshot.scenario.resultDelayMs,
    });
  }, [snapshot?.streamEpoch, snapshot?.scenario.scenarioVersion]);

  async function send(action: Action, retry = false) {
    const attempt =
      retry && uncertain ? uncertain : { key: crypto.randomUUID(), action };
    setBusy(true);
    setError('');

    try {
      await request('/api/vehicles/vehicle-01/commands', {
        method: 'POST',
        headers: { 'Idempotency-Key': attempt.key },
        body: JSON.stringify({ action: attempt.action }),
      });
      setUncertain(null);
    } catch (e) {
      if (!(e instanceof HttpError) || e.status >= 500) {
        setUncertain(attempt);
        setError(
          'Não recebemos a resposta da API. O resultado é incerto; consulte o histórico ou reenvie o mesmo pedido com segurança.',
        );
      } else {
        setUncertain(null);
        setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function configure() {
    setBusy(true);
    setError('');

    try {
      await request<Scenario>('/demo/vehicles/vehicle-01/scenario', {
        method: 'PUT',
        body: JSON.stringify(scenario),
      });
      setInspection(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setBusy(true);
    setError('');

    try {
      await request('/demo/reset', { method: 'POST', body: '{}' });

      setScenario({
        mode: 'normal',
        executionDelayMs: 350,
        resultDelayMs: 0,
      });

      setInspection(null);
      setEvents(null);
      setUncertain(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function inspect() {
    try {
      setInspection(
        await request<Inspection>('/demo/vehicles/vehicle-01/scenario'),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function showEvents(c: Command) {
    setSelected(c.id);

    try {
      setEvents(
        await request<AuditEvent[]>('/api/commands/' + c.id + '/events'),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const history = (
    <section className='panel history-panel'>
      <div className='section-title'>
        <div>
          <span className='eyebrow'>RASTREABILIDADE</span>
          <h2>Histórico de comandos</h2>
        </div>
        <span className='subtle'>{commands.length} registros</span>
      </div>
      {commands.length ? (
        <div className='table-scroll'>
          <table>
            <thead>
              <tr>
                <th>Comando</th>
                <th>Horário</th>
                <th>Resultado</th>
                <th>Evidências</th>
              </tr>
            </thead>
            <tbody>
              {commands.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>
                      {c.action === 'LOCK'
                        ? 'Travar portas'
                        : 'Destravar portas'}
                    </strong>
                    <code title={c.id}>{c.id.slice(0, 8)}</code>
                  </td>
                  <td>{time(c.createdAt)}</td>
                  <td>
                    <span className={'badge ' + c.status.toLowerCase()}>
                      {statusLabel[c.status]}
                    </span>
                  </td>
                  <td>
                    <button
                      className='text-button'
                      onClick={() => void showEvents(c)}
                    >
                      Ver eventos <ChevronRight size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className='empty'>
          <History size={26} />
          <p>Nenhum comando enviado</p>
          <span>As operações e seus resultados aparecerão aqui.</span>
        </div>
      )}
      {events && (
        <div className='event-list'>
          <div className='section-title'>
            <h3>Eventos · {selected.slice(0, 8)}</h3>
            <button className='text-button' onClick={() => setEvents(null)}>
              Fechar
            </button>
          </div>
          {events.map((e) => (
            <div className='event' key={e.id}>
              <time>{time(e.occurredAt)}</time>
              <code>{e.type}</code>
              <small>{JSON.stringify(e.details)}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className='app-shell'>
      <aside className='sidebar'>
        <a className='brand' href='#' aria-label='VehicleFlow QA início'>
          <span className='brand-mark'>
            <Activity size={24} />
          </span>
          <span>
            VehicleFlow<span className='brand-qa'>QA</span>
          </span>
        </a>
        <div className='workspace-label'>CONNECTED VEHICLE LAB</div>
        <nav aria-label='Navegação principal'>
          {[
            {
              id: 'dashboard',
              label: 'Visão geral',
              icon: CarFront,
            },
            { id: 'history', label: 'Histórico', icon: History },
            {
              id: 'guide',
              label: 'Roteiro de validação',
              icon: ShieldCheck,
            },
          ].map((item) => (
            <button
              key={item.id}
              className={tab === item.id ? 'nav-item active' : 'nav-item'}
              onClick={() => setTab(item.id)}
            >
              <item.icon size={19} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className='sidebar-foot'>
          <span className='local-tag'>LOCALHOST</span>
          <p>
            Ambiente de demonstração
            <br />
            Veículo de software · v0.1
          </p>
        </div>
      </aside>
      <div className='workspace'>
        <header className='topbar'>
          <div className='breadcrumb'>
            Laboratório <ChevronRight size={14} />{' '}
            <strong>
              {tab === 'history'
                ? 'Histórico'
                : tab === 'guide'
                  ? 'Validação'
                  : 'Visão geral'}
            </strong>
          </div>
          <span
            className={'stream-state ' + (connected ? 'connected' : '')}
            role='status'
            data-testid='stream-status'
          >
            <Radio size={15} />
            {connected ? 'Atualizações conectadas' : 'Reconectando'}
          </span>
        </header>
        <main>
          <div className='page-heading'>
            <div>
              <span className='eyebrow'>CONTROLE E VALIDAÇÃO</span>
              <h1>Seu veículo. Cada sinal.</h1>
              <p>
                Acompanhe comandos, provoque falhas e valide o fluxo completo.
              </p>
            </div>
            <span className='environment'>
              <FlaskConical size={17} /> Simulação local
            </span>
          </div>
          {error && (
            <Toast
              message={error}
              onDismiss={() => setError('')}
              duration={uncertain ? 0 : 6000}
            >
              {uncertain && (
                <button
                  className='text-button'
                  disabled={busy || !connected}
                  onClick={() => void send(uncertain.action, true)}
                >
                  Reenviar o mesmo pedido
                </button>
              )}
            </Toast>
          )}
          {tab === 'dashboard' && (
            <>
              <div className='stats-grid'>
                <div className='stat panel'>
                  <span>Conexão do veículo</span>
                  <strong data-testid='vehicle-connection'>
                    {vehicle?.connectionStatus === 'ONLINE' ? (
                      <>
                        <Wifi size={20} />
                        Online
                      </>
                    ) : (
                      <>
                        <WifiOff size={20} />{' '}
                        {vehicle ? 'Offline' : 'Aguardando'}
                      </>
                    )}
                  </strong>
                  <small>
                    {vehicle?.connectionStatus === 'OFFLINE'
                      ? 'Estado conhecido pode estar desatualizado'
                      : 'Canal do veículo disponível'}
                  </small>
                </div>
                <div className='stat panel'>
                  <span>Estado conhecido das portas</span>
                  <strong data-testid='door-state'>
                    {locked ? (
                      <LockKeyhole size={20} />
                    ) : (
                      <UnlockKeyhole size={20} />
                    )}{' '}
                    {vehicle
                      ? locked
                        ? 'Travadas'
                        : vehicle.knownDoorState === 'UNLOCKED'
                          ? 'Destravadas'
                          : 'Desconhecido'
                      : 'Aguardando'}
                  </strong>
                  <small>
                    Última confirmação: {time(vehicle?.lastConfirmedAt ?? null)}
                  </small>
                </div>
                <div className='stat panel'>
                  <span>Operações nesta sessão</span>
                  <strong>
                    {commands.length}
                    <span className='stat-unit'>comandos</span>
                  </strong>
                  <small>
                    {commands.filter((c) => c.status === 'CONFIRMED').length}{' '}
                    confirmados ·{' '}
                    {
                      commands.filter(
                        (c) => c.status === 'EXPIRED' || c.status === 'FAILED',
                      ).length
                    }{' '}
                    sem confirmação de sucesso
                  </small>
                </div>
              </div>
              <div className='main-grid'>
                <section className='panel vehicle-panel'>
                  <div className='section-title'>
                    <div>
                      <span className='eyebrow'>VEÍCULO CONECTADO</span>
                      <h2>{vehicle?.name ?? 'Atlas E1'}</h2>
                    </div>
                    <span className='vehicle-id'>VEHICLE-01</span>
                  </div>
                  <div
                    className={
                      'vehicle-stage vehicle-state-' +
                      (appliedScenario?.mode ?? 'normal')
                    }
                  >
                    <span
                      className='vehicle-condition'
                      data-testid='vehicle-condition'
                    >
                      {applied}
                    </span>
                    <div className='stage-grid' />
                    <Vehicle locked={locked} />
                    <span
                      className={'door-caption ' + (locked ? 'secured' : '')}
                    >
                      {locked ? (
                        <LockKeyhole size={14} />
                      ) : (
                        <UnlockKeyhole size={14} />
                      )}{' '}
                      {locked ? 'Portas travadas' : 'Portas destravadas'}
                    </span>
                  </div>
                  <div className='action-row'>
                    <button
                      className='primary'
                      disabled={disabled}
                      onClick={() => void send('LOCK')}
                    >
                      <LockKeyhole size={18} />
                      Travar portas
                    </button>
                    <button
                      className='secondary'
                      disabled={disabled}
                      onClick={() => void send('UNLOCK')}
                    >
                      <UnlockKeyhole size={18} />
                      Destravar portas
                    </button>
                  </div>
                  <p className='helper'>
                    <CircleHelp size={14} />
                    {offline
                      ? 'Veículo offline. Volte à operação normal para enviar comandos.'
                      : 'O estado só muda após a confirmação do veículo.'}
                  </p>
                  <div
                    className={
                      'command-card ' + (current?.status.toLowerCase() ?? '')
                    }
                    aria-live='polite'
                    data-testid='current-command'
                  >
                    <span className='eyebrow'>ÚLTIMO COMANDO</span>
                    <strong>
                      {current
                        ? statusLabel[current.status]
                        : 'Pronto para o primeiro comando'}
                    </strong>
                    <span>
                      {current
                        ? (current.action === 'LOCK'
                            ? 'Travar portas'
                            : 'Destravar portas') +
                          ' · ' +
                          time(current.createdAt)
                        : 'Escolha uma ação para iniciar a validação.'}
                    </span>
                    {current?.failureCode && (
                      <span>
                        {current.failureCode === 'CONFIRMATION_TIMEOUT'
                          ? 'A execução não pôde ser confirmada no prazo.'
                          : 'O simulador informou falha ao executar a ação.'}
                      </span>
                    )}
                    {current && <code>{current.id}</code>}
                  </div>
                </section>
                <section className='panel scenario-panel'>
                  <div className='section-title'>
                    <div>
                      <span className='eyebrow'>INJEÇÃO DE FALHAS</span>
                      <h2>Controle do simulador</h2>
                    </div>
                    <FlaskConical size={22} className='teal' />
                  </div>
                  <p className='section-description'>
                    Aplique a condição no veículo. Comandos ainda não executados
                    também respeitam a mudança.
                  </p>
                  <label>
                    Cenário
                    <select
                      aria-label='Cenário'
                      value={scenario.mode}
                      onChange={(e) =>
                        setScenario({
                          ...scenario,
                          mode: e.target.value as Scenario['mode'],
                        })
                      }
                    >
                      {Object.entries(modeLabel).map(([value, label]) => (
                        <option value={value} key={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className='input-pair'>
                    <label>
                      Execução (ms)
                      <input
                        aria-label='Atraso de execução'
                        type='number'
                        min='0'
                        max='30000'
                        value={scenario.executionDelayMs}
                        onChange={(e) =>
                          setScenario({
                            ...scenario,
                            executionDelayMs: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      Confirmação (ms)
                      <input
                        aria-label='Atraso de confirmação'
                        type='number'
                        min='0'
                        max='30000'
                        value={scenario.resultDelayMs}
                        onChange={(e) =>
                          setScenario({
                            ...scenario,
                            resultDelayMs: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                  <button
                    className='secondary full'
                    disabled={busy || !connected}
                    onClick={() => void configure()}
                  >
                    Aplicar cenário
                  </button>
                  <div className='applied'>
                    <span>Configuração aplicada</span>
                    <strong data-testid='applied-scenario'>{applied}</strong>
                  </div>
                  <div className='scenario-note'>
                    <Unplug size={18} />
                    <p>
                      Offline e falhas são intencionais. O teste passa quando o
                      sistema reage como esperado.
                    </p>
                  </div>
                  <div className='demo-actions'>
                    <button
                      className='text-button'
                      onClick={() => void inspect()}
                    >
                      Inspecionar simulador
                    </button>
                    <button
                      className='text-button'
                      disabled={busy || !connected}
                      onClick={() => void reset()}
                    >
                      <RotateCcw size={14} />
                      Reiniciar sessão
                    </button>
                  </div>
                  {inspection && (
                    <dl className='inspection'>
                      <div>
                        <dt>Portas simuladas</dt>
                        <dd>{inspection.doorState}</dd>
                      </div>
                      <div>
                        <dt>Recebidos / tentativas / execuções</dt>
                        <dd>
                          {inspection.receivedCount} /{' '}
                          {inspection.executionAttemptCount} /{' '}
                          {inspection.executionCount}
                        </dd>
                      </div>
                      <div>
                        <dt>Tarefas pendentes</dt>
                        <dd>{inspection.pendingTasks}</dd>
                      </div>
                    </dl>
                  )}
                </section>
              </div>
              {history}
            </>
          )}
          {tab === 'history' && history}
          {tab === 'guide' && (
            <section className='panel guide'>
              <span className='eyebrow'>DEMONSTRAÇÃO E2E</span>
              <h2>Um fluxo. Várias condições.</h2>
              <p>
                Use os controles do simulador e acompanhe o comportamento
                abaixo. Os testes automatizados geram relatório HTML e trace em
                caso de falha.
              </p>
              <div className='guide-grid'>
                {[
                  [
                    'Operação normal',
                    'Trave e destrave. O painel deve aguardar a confirmação antes de atualizar as portas.',
                  ],
                  [
                    'Veículo offline',
                    'Aplique offline: as ações ficam indisponíveis e a API rejeita novos comandos. Uma operação já aceita não será executada após a queda.',
                  ],
                  [
                    'Falha de execução',
                    'Aplique falha. O comando deve falhar com motivo explícito e manter as portas.',
                  ],
                  [
                    'Confirmação tardia',
                    'Use execução de 350 ms e confirmação de 6000 ms. O resultado expira; a confirmação tardia não altera o estado conhecido.',
                  ],
                  [
                    'Concorrência e duplicidade',
                    'Testes de API verificam conflito entre comandos e repetição segura da mesma chave.',
                  ],
                  [
                    'Recuperação SSE',
                    'Ao reconectar, um snapshot recupera o estado atual sem recriar comandos.',
                  ],
                ].map(([title, detail]) => (
                  <article key={title}>
                    <ShieldCheck size={20} />
                    <h3>{title}</h3>
                    <p>{detail}</p>
                  </article>
                ))}
              </div>
            </section>
          )}
          <footer>
            <span>VehicleFlow QA · Laboratório de integração</span>
            <span>Interface · API · Veículo simulado</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
