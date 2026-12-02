# VehicleFlow QA — Interface e definição funcional

> MVP local implementado — 2 de dezembro de 2026.
> Somente localhost; dados em memória; sem commit ou push.

## Executar a versão local

Requisito: Node.js 24+ e npm. Os dois repositórios devem estar lado a lado na pasta projects.

Primeiro, no repositório vehicleflow-qa-api:

```powershell
npm ci
Copy-Item .env.example .env # somente se ainda não houver .env
npm run dev
```

Em outro terminal, neste repositório vehicleflow-qa:

```powershell
npm ci
Copy-Item .env.example .env # somente se ainda não houver .env
npm run dev
```

Abrir http://127.0.0.1:5173. API: porta 3001; simulador: porta 3002. Os arquivos .env locais já foram preparados nesta implementação e são ignorados pelo Git. ENABLE_DEMO_CONTROLS=true habilita os controles locais no backend.

### Verificações e evidências

```powershell
npm run typecheck
npm run build
npm run format
npm run format:check
npx playwright install chromium # preparação inicial do navegador
npm test
npm run test:report
```

O teste E2E inicia instâncias isoladas nas portas 3301 (API), 3302 (simulador), 3303 (proxy de falhas do harness) e 5175 (interface). Não usa nem apaga a sessão da demonstração nas portas 3001/3002/5173. O backend deve ter suas dependências instaladas. Não execute outra suíte ao mesmo tempo nessas portas de teste.

Relatório HTML: playwright-report/index.html. Cada teste anexa comandos, eventos e inspeção do simulador. Logs dos serviços e revisões Git (incluindo indicador de alterações locais) ficam em artifacts/. Screenshots e traces de falha ficam em test-results/. O proxy de interrupção SSE existe somente no harness, nunca na API da demonstração.

### Formatação

Prettier 3.10.1 instalado localmente e fixado em versão exata, com configuração explícita em .prettierrc.json (aspas simples em JS/TS e JSX, indentação de 2 espaços, largura preferida de 80 colunas, ponto e vírgula, vírgulas finais e finais de linha LF), .prettierignore para artefatos e formatOnSave no VS Code. Usar npm run format para formatar e npm run format:check para verificar. Nenhum outro formatador ou linter foi adicionado. Referência: https://prettier.io/docs/install.

### Estado da implementação

Interface React, integração SSE, comandos HTTP, histórico, eventos e controles de falha implementados. Suíte E2E cobre sucesso, offline, falha explícita, atraso, bloqueio de concorrência, reconexão SSE, reset e viewport mobile. Duplicidade e conflitos de chave têm cobertura direta no backend.

Os próximos capítulos preservam a definição funcional do projeto. A estrutura efetiva inicial é src/App.tsx, src/components/Vehicle.tsx, src/services/, src/styles.css e tests/e2e/. A organização mais granular descrita abaixo é referência de evolução. Não há IA, mobile, WebSocket ou infraestrutura remota nesta versão. Mensagens SSE malformadas são rejeitadas e encerram o stream; nesse caso, recarregar a página.

## Objetivo

Construir uma demonstração local de validação E2E de comandos de um veículo conectado. O usuário solicita o travamento ou destravamento das portas, acompanha o processamento e recebe o resultado confirmado pelo veículo simulado.

A interface representa a ponta de interação do usuário. A API e o simulador ficam em [vehicleflow-qa-api](https://github.com/PSjoon/vehicleflow-qa-api). O MVP não representa uma integração com veículo real, nem cobertura mobile ou validação automotiva certificada.

Este README é a referência funcional proposta: descreve os comportamentos que o backend deve garantir e que os testes devem comprovar. O README da API detalha sua implementação técnica. Mudanças nas regras devem ser refletidas nos dois documentos e nos testes correspondentes.

## Escopo do MVP

- Um veículo fictício, com identificador estável e nome de exibição.
- Painel com conexão, estado conhecido das portas e comando em andamento.
- Solicitação de travamento e destravamento.
- Histórico de comandos com resultado e identificador para rastreamento.
- Controles de demonstração para configurar o simulador.
- Testes web e E2E com Playwright executados localmente.
- Execução local com dados fictícios, sem depender de serviços pagos.

## Fluxo principal

1. O painel abre uma conexão SSE e recebe um snapshot inicial consistente do veículo, dos comandos e do histórico limitado.
2. O usuário solicita travar ou destravar as portas.
3. A API valida o pedido e cria um comando pendente.
4. O simulador recebe o comando, processa e envia o resultado à API.
5. A API publica atualizações por SSE e o painel acompanha o comando até um estado terminal, sem polling periódico.
6. Apenas uma confirmação válida atualiza o estado conhecido das portas.
7. O histórico permite consultar o resultado e os eventos do comando.

Receber um pedido na API não significa que a ação foi executada no veículo.

## Regras de negócio propostas

| ID    | Regra                                | Comportamento esperado                                                                                                                                                                                                         |
| ----- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RN-01 | Veículo e ação devem ser válidos     | Aceitar somente veículo cadastrado e ações LOCK ou UNLOCK. Pedido inválido não cria comando.                                                                                                                                   |
| RN-02 | Comando começa pendente              | Após o aceite, mostrar “Aguardando confirmação”, sem antecipar sucesso.                                                                                                                                                        |
| RN-03 | Confirmação determina o estado       | Atualizar portas somente após confirmação correspondente ao comando ativo e ao veículo correto.                                                                                                                                |
| RN-04 | Estados terminais são imutáveis      | Um comando termina como CONFIRMED, FAILED ou EXPIRED. Não volta a PENDING.                                                                                                                                                     |
| RN-05 | Veículo offline                      | Recusar novos comandos com HTTP 409 (VEHICLE_OFFLINE), sem criar operação ou acionar o veículo. Comandos interrompidos não são retomados na reconexão.                                                                         |
| RN-06 | Prazo de confirmação                 | Proposta inicial: 5 segundos, contados pelo backend a partir da criação. O relógio da interface não decide o resultado.                                                                                                        |
| RN-07 | Falha explícita                      | Uma falha de execução comunicada dentro do prazo encerra como FAILED e mantém o estado conhecido das portas.                                                                                                                   |
| RN-08 | Idempotência                         | Repetir a mesma chave com o mesmo veículo e ação retorna o mesmo comando e não executa novamente. Reutilizar a chave para outro pedido retorna conflito.                                                                       |
| RN-09 | Um comando pendente por veículo      | Um novo pedido com outra chave enquanto houver comando pendente retorna conflito. A interface desabilita os botões, mas a API também aplica a regra.                                                                           |
| RN-10 | Ação já satisfeita                   | Rejeitar novo pedido quando o estado conhecido já corresponde à ação: HTTP 409, código DOOR_ALREADY_IN_STATE e toast de erro. Não criar comando nem enviar ao simulador. Replay da chave original permanece idempotente (200). |
| RN-11 | Eventos duplicados ou tardios        | Não alteram comandos terminais nem o estado conhecido das portas. Registrar o motivo da rejeição.                                                                                                                              |
| RN-12 | Falha de comunicação com a API       | Não afirmar que o pedido falhou ou teve sucesso sem saber o resultado. Preservar a chave e permitir consultar ou repetir o mesmo pedido com segurança.                                                                         |
| RN-13 | Estado conhecido não é certeza atual | Exibir última confirmação e, quando offline, indicar que o estado pode estar desatualizado.                                                                                                                                    |
| RN-14 | Rastreabilidade                      | Comando, eventos e evidências devem compartilhar commandId; não registrar segredos nos logs.                                                                                                                                   |

A confirmação tardia é ignorada no estado conhecido para manter a demonstração previsível. Isso não comprova o estado físico atual de um veículo real. Reconciliação por telemetria é uma evolução fora deste MVP.

## Estados apresentados

| Estado técnico | Texto sugerido                 | Efeito sobre portas              |
| -------------- | ------------------------------ | -------------------------------- |
| PENDING        | Aguardando confirmação         | Mantém o último estado conhecido |
| CONFIRMED      | Comando confirmado             | Atualiza para LOCKED ou UNLOCKED |
| FAILED         | Não foi possível executar      | Mantém o último estado conhecido |
| EXPIRED        | Veículo não confirmou no prazo | Mantém o último estado conhecido |

Falha de consulta do painel deve aparecer separadamente do resultado do comando. Perder a conexão com a API não transforma automaticamente um comando em FAILED.

## Interface proposta

- **Painel:** identificação, conexão ONLINE/OFFLINE, portas LOCKED/UNLOCKED/UNKNOWN, última confirmação e ações.
- **Comando atual:** ação, estado, horário, commandId e motivo de falha quando houver.
- **Histórico:** lista dos comandos e acesso aos seus eventos.
- **Controles de demonstração:** modo normal, offline, atraso e falha; visualmente separados das ações do usuário.
- **Evidências:** geradas localmente pelo framework; não precisam de uma tela própria no MVP.

Usar nomes acessíveis nos controles e data-testid em pontos necessários para automação. Feedback de processamento e erros deve ser legível e não depender apenas de cor.

## Arquitetura e tecnologias propostas

- React + TypeScript + Vite para interface.
- Cliente HTTP tipado e TanStack Query para solicitações, consultas pontuais e cache; EventSource para receber atualizações por SSE.
- Decisão definida: comandos por HTTP e atualizações API → interface por SSE, sem polling periódico.
- Playwright + TypeScript para testes web e E2E.
- Scripts locais para build, testes e geração das evidências da execução.

```text
src/
  app/                  # Inicialização e composição
  components/           # Componentes acessíveis reutilizáveis
  features/
    vehicle/            # Painel e estado conhecido
    commands/           # Solicitação e acompanhamento
    history/            # Histórico e eventos
    simulator/          # Controles de demonstração
  services/             # Cliente HTTP e contratos
  styles/
tests/
  fixtures/             # Preparação e limpeza por cenário
  clients/              # Clientes da API para suporte aos testes
  pages/                # Abstrações de interface quando úteis
  e2e/                  # Jornadas reais entre os componentes
# GitHub Actions fica fora da estrutura do MVP local.
```

Estrutura de referência para evolução; consultar a estrutura efetiva no início deste README. Testes unitários e de integração do backend pertencem ao repositório da API.

## Atualizações em tempo real com SSE

Decisão aprovada: usar Server-Sent Events na interface. A criação de comandos continua por POST HTTP; SSE entrega somente atualizações do servidor para o navegador.

- Uma conexão EventSource por painel ativo: GET /api/vehicles/:vehicleId/stream, com Content-Type text/event-stream.
- Ao conectar ou reconectar, receber primeiro um evento state.snapshot com veículo, comandos e histórico limitado. Em seguida, receber state.updated com a mesma projeção completa após cada mudança relevante.
- Snapshot e assinatura devem ser coordenados no servidor para não perder mudanças entre a leitura inicial e o início das notificações.
- Cada mensagem de estado contém streamEpoch (geração do estado do servidor) e revision crescente nessa geração. Ignorar revisões antigas ou repetidas; um novo snapshot de outra geração substitui o cache após reset ou reinício.
- O MVP ressincroniza por snapshot a cada conexão; não depende de replay de eventos nem de armazenamento durável do cursor Last-Event-ID.
- Usar um heartbeat em comentário SSE para manter e observar a conexão. Não é polling nem altera estado de negócio.
- EventSource tenta reconectar após interrupção. Mostrar “Reconectando” e marcar os dados como potencialmente desatualizados; queda do stream não significa veículo offline nem comando FAILED.
- Enquanto desconectado ou aguardando snapshot, bloquear novos comandos na interface. A API continua controlando concorrência e prazo dos pedidos já aceitos.
- Atualizações SSE são a autoridade para o estado exibido. Uma resposta HTTP atrasada de criação não pode sobrescrever um comando terminal já recebido pelo stream.
- Fechar EventSource ao desmontar o painel para evitar conexões e listeners duplicados.

Testar recebimento de estados pendente e terminal, reconexão após comando concluído durante a queda, revisão duplicada/antiga, reset com nova geração, resposta HTTP atrasada e encerramento da conexão ao sair da tela.

## Cenários de aceitação prioritários

1. Travar um veículo online inicialmente destravado e conferir confirmação na interface, API e simulador.
2. Destravar um veículo online inicialmente travado.
3. Com veículo offline, bloquear ações na interface e rejeitar novos pedidos com 409, mantendo o estado conhecido.
4. Com atraso menor que o prazo, permanecer pendente antes de confirmar.
5. Com atraso maior que o prazo, expirar e rejeitar confirmação tardia.
6. Com falha explícita, apresentar FAILED sem modificar portas.
7. Repetir uma chave idempotente sem criar outra execução.
8. Recusar comando concorrente para o mesmo veículo.
9. Recusar confirmação duplicada ou incompatível sem corromper o estado.

Cenários 7–9 também terão validação direta na API. Evitar duplicar todos os detalhes técnicos na suíte de navegador.

## Testes negativos com falhas controladas

Os controles do simulador serão usados tanto na demonstração manual quanto na preparação automatizada dos testes. Cada cenário deve provocar uma condição conhecida e comprovar a reação correta da aplicação. Um teste negativo passa quando o sistema trata a falha conforme a regra, não quando o teste termina com erro.

| ID / prioridade | Preparação e falha forçada                                                                                                 | Resultado esperado                                                                                                           | Evidências e camada principal                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| NEG-01 / P0     | Aplicar offline pelo controle do simulador                                                                                 | Interface bloqueia ações; API retorna 409 VEHICLE_OFFLINE; não cria comando nem executa                                      | E2E + API: conexão, estado das portas e contadores                                                         |
| NEG-02 / P0     | Configurar failure antes de solicitar LOCK                                                                                 | PENDING → FAILED com motivo; portas inalteradas; nenhuma execução bem-sucedida                                               | E2E: mensagem, resposta consultável e eventos; RN-07                                                       |
| NEG-03 / P0     | Configurar atraso de execução maior que o prazo do comando                                                                 | EXPIRED; simulador verifica prazo e não executa; aguardar liberação da tarefa e comprovar ausência de efeito tardio          | Integração + E2E representativo: estados dos dois lados e contador; RN-06/11                               |
| NEG-04 / P1     | Executar dentro do prazo, mas atrasar somente a entrega da confirmação para depois da expiração                            | API mantém EXPIRED e estado conhecido anterior; confirmação tardia gera RESULT_IGNORED; portas simuladas podem já ter mudado | Integração: execução registrada, estados divergentes explicitamente conhecidos e rejeição tardia; RN-11/13 |
| NEG-05 / P0     | Manter o primeiro comando pendente com atraso controlado; enviar outro comando com chave diferente                         | Segundo pedido retorna 409 e não chega ao simulador; interface bloqueia novas ações durante pendência                        | API + verificação web: comandos registrados e contador; RN-09                                              |
| NEG-06 / P0     | Reenviar pedido com a mesma chave; depois reutilizá-la com ação diferente                                                  | Repetição retorna o mesmo commandId sem nova execução; conteúdo diferente retorna 409                                        | API: respostas, um único comando e uma execução no modo normal; RN-08                                      |
| NEG-07 / P1     | Bloquear reconexão SSE de um único cliente, encerrar seu stream e concluir comando durante a queda; depois liberar conexão | Painel indica reconexão, bloqueia novas ações e não inventa falha do veículo; novo snapshot recupera o resultado final       | E2E: indicador da conexão, commandId e estado após reconectar                                              |
| NEG-08 / P1     | Agendar resposta atrasada e executar reset antes de sua entrega; iniciar cenário novo                                      | Nova geração substitui o estado; tarefa antiga não altera a nova massa nem comandos                                          | Integração + E2E representativo: streamEpoch e ausência de efeitos da geração anterior                     |

NEG-04 demonstra resultado não confirmado, não certeza de ausência de execução física. A interface deve preservar essa distinção. Falha de execução do veículo, desconexão do veículo e perda do SSE são condições diferentes, com controles e resultados separados.

Preparação padrão: reset coordenado → configuração confirmada do cenário → assinatura SSE pronta → ação → observação do resultado → validação do estado e dos efeitos → limpeza. A configuração deve retornar a versão efetiva antes da ação. Para cenários que mudam falhas durante a execução, sincronizar por evento ou barreira controlada, nunca por sleep arbitrário.

A maioria dos testes configura falhas pela API de suporte, sem depender de cliques nos controles. Um teste específico valida que os controles visuais aplicam a mesma configuração. A interrupção SSE deve afetar somente o cliente selecionado, preservando HTTP e comunicação API–simulador.

Cenários implementados nas suítes locais de API/integração e E2E, conforme cobertura descrita no início deste documento.

## Estratégia de execução e evidências

- Cada teste começa com massa e configuração conhecidas, sem depender do teste anterior.
- Para o MVP de um veículo, executar E2E com um worker. Paralelismo exige isolamento por veículo ou por instância.
- Esperar condições observáveis com prazo limitado, sem sleeps fixos para sincronizar o fluxo.
- Coletar relatório HTML e, em falhas, screenshot, trace e logs correlacionados.
- Na execução local, iniciar API, simulador e interface, aguardar health checks e executar a suíte.
- Scripts locais retornam código de saída diferente de zero quando build ou testes falham. Retentativas não devem esconder instabilidade.
- Registrar as revisões locais da interface e da API nas evidências para permitir reprodução.

## Infraestrutura definida: somente localhost

O MVP executará inteiramente na máquina do desenvolvedor: interface em http://127.0.0.1:5173, API em http://127.0.0.1:3001 e simulador em http://127.0.0.1:3002. Usar 127.0.0.1 de forma consistente nos scripts, URLs e WEB_ORIGIN; os processos devem escutar apenas no loopback.

Inicialização, build, testes e geração de relatórios são feitos pelos scripts locais documentados acima. SSE funciona nessa arquitetura sem serviço externo. Evidências ficam no disco local; dados em memória são reinicializados ao encerrar os processos.

Não fazem parte da entrega atual: deploy, serviços cloud, Docker, GitHub Actions ou qualquer pipeline remoto. Essas integrações ficam como evoluções futuras. A execução da demonstração não exige serviços pagos ou chamadas externas; a preparação inicial ainda pode exigir internet para instalar dependências.

## Configuração prevista

- VITE_API_BASE_URL: endereço público da API local; proposta http://127.0.0.1:3001.
- Interface: proposta http://127.0.0.1:5173.
- Chaves e segredos nunca devem usar variáveis VITE_, pois são públicas no navegador.
- Comandos de instalação e execução disponíveis no início deste README.

## Limites e evoluções

Fora do MVP: aplicativo mobile, dispositivos reais, veículo físico, autenticação de produção, nuvem real, MQTT, Kafka, reconciliação de telemetria e integrações Jira/TestRail/Xray.

IA é uma evolução opcional para resumir falhas com base em evidências. Não decide o resultado dos testes, não inventa evidências e não controla regras operacionais.

## Pontos para evolução após revisão

- Confirmar o recorte de um veículo e apenas travar/destravar.
- Validar o prazo de 5 segundos e o comportamento offline sem fila persistente.
- Confirmar a limitação de um comando pendente por veículo.
- Escolher se histórico em memória é suficiente para a demonstração.
- SSE definido para API → interface; HTTP implementado entre API e simulador. WebSocket/MQTT ficam para evolução.
- Definir o visual e a prioridade dos cenários para a apresentação.

## Contrato de resposta e padrão AAA

Todas as respostas JSON de sucesso da API e do simulador contêm message não vazia e os dados em data, inclusive listagens e health checks:

```json
{ "message": "OK", "data": { "status": "ok" } }
```

Erros preservam message descritiva, code e requestId. Mensagens SSE de estado também contêm message: "OK", mantendo os campos de snapshot na raiz. Heartbeats SSE são comentários de protocolo, não respostas JSON. HTTP 202 significa apenas aceite do pedido, não confirmação de execução.

Os consumidores desembrulham data no cliente HTTP. Os exemplos de recurso anteriores representam o conteúdo desse campo. A suíte segue o padrão [AAA](tests/README.md), com setup e evidências separados das verificações de negócio.

## Espaçamento automático no Prettier

O plugin @luzixu/prettier-plugin-block-padding (versão exata 0.0.26) está registrado em .prettierrc.json. Ele aplica uma linha em branco ao redor de blocos e expressões multilinha (incluindo funções e schemas Zod) e entre membros de classe. A regra roda pelo próprio npm run format e pela extensão Prettier ao salvar; não há inserção manual ou ESLint. Aspas simples e indentação de 2 espaços permanecem.

## Cenário como condição real do veículo

Aplicar um cenário não trava ou destrava portas. O controle altera o estado do simulador: offline bloqueia novos pedidos (409 VEHICLE_OFFLINE), failure faz a tentativa falhar sem mover portas e delay atrasa execução/resultado. Normal restaura a disponibilidade sem enviar comandos automaticamente.

O simulador usa sua configuração efetiva, não aceita cenário dentro do payload de comando e revalida trabalhos pendentes. O snapshot SSE inclui scenario, sincronizando carro, indicador e controles em todas as abas. Se o veículo ficar offline depois de executar, uma confirmação ainda não enviada é descartada e o comando pode expirar com estado físico incerto; a execução física nunca é desfeita artificialmente.
