import { test, expect } from '../fixtures/vehicle';

test('travar portas aguarda confirmação antes de atualizar estado', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.configure('normal', 600);
  });
  await test.step('Act', async () => {
    await page
      .getByRole('button', { name: 'Travar portas', exact: true })
      .click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('current-command')).toContainText(
      'Aguardando confirmação',
    );
    await expect(page.getByTestId('door-state')).toHaveText('Destravadas');
    await expect(page.getByTestId('current-command')).toContainText(
      'Comando confirmado',
    );
    await expect(page.getByTestId('door-state')).toHaveText('Travadas');
  });
});

test('destravar portas confirma transição de veículo travado', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.seedCommand();
    await expect(page.getByTestId('door-state')).toHaveText('Travadas');
  });
  await test.step('Act', async () => {
    await page
      .getByRole('button', { name: 'Destravar portas', exact: true })
      .click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('door-state')).toHaveText('Destravadas');
    await expect(page.getByTestId('current-command')).toContainText(
      'Comando confirmado',
    );
  });
});

test('NEG-01: controle offline altera o veículo e bloqueia suas ações', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await page.getByLabel('Cenário', { exact: true }).selectOption('offline');
  });
  await test.step('Act', async () => {
    await page.getByRole('button', { name: 'Aplicar cenário' }).click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('vehicle-connection')).toHaveText('Offline');
    await expect(page.getByTestId('vehicle-condition')).toHaveText(
      'Veículo offline',
    );
    await expect(
      page.getByRole('button', { name: 'Travar portas', exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Destravar portas', exact: true }),
    ).toBeDisabled();
    expect(await vehicleApi.history()).toHaveLength(0);
    const inspection = await vehicleApi.inspection();
    expect(inspection.executionCount).toBe(0);
    expect(inspection.doorState).toBe('UNLOCKED');
  });
});

test('voltar ao modo normal libera comandos sem executar uma ação sozinho', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.configure('offline');
    await expect(page.getByTestId('vehicle-connection')).toHaveText('Offline');
    await page.getByLabel('Cenário', { exact: true }).selectOption('normal');
  });
  await test.step('Act', async () => {
    await page.getByRole('button', { name: 'Aplicar cenário' }).click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('vehicle-connection')).toHaveText('Online');
    await expect(
      page.getByRole('button', { name: 'Travar portas', exact: true }),
    ).toBeEnabled();
    expect(await vehicleApi.history()).toHaveLength(0);
    expect((await vehicleApi.inspection()).executionCount).toBe(0);
  });
});

test('NEG-02: falha explícita preserva portas e mostra motivo', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.configure('failure');
  });
  await test.step('Act', async () => {
    await page
      .getByRole('button', { name: 'Travar portas', exact: true })
      .click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('current-command')).toContainText(
      'Não foi possível executar',
    );
    await expect(page.getByTestId('current-command')).toContainText(
      'O simulador informou falha',
    );
    await expect(page.getByTestId('door-state')).toHaveText('Destravadas');
  });
});

test('histórico permite consultar evidências do comando', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.seedCommand();
    await expect(page.getByTestId('door-state')).toHaveText('Travadas');
  });
  await test.step('Act', async () => {
    await page.getByRole('button', { name: 'Ver eventos' }).click();
  });
  await test.step('Assert', async () => {
    await expect(
      page.getByText('COMMAND_CONFIRMED', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('COMMAND_CREATED', { exact: true }),
    ).toBeVisible();
  });
});

test('NEG-03/05: atraso expira e bloqueia concorrência', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.configure('delay', 5600);
  });
  await test.step('Act', async () => {
    await page
      .getByRole('button', { name: 'Travar portas', exact: true })
      .click();
  });
  await test.step('Assert', async () => {
    await expect(
      page.getByRole('button', { name: 'Destravar portas', exact: true }),
    ).toBeDisabled();
    await expect(page.getByTestId('current-command')).toContainText(
      'Veículo não confirmou no prazo',
    );
    await expect
      .poll(async () => (await vehicleApi.inspection()).pendingTasks)
      .toBe(0);
    expect((await vehicleApi.inspection()).executionCount).toBe(0);
  });
});

test('NEG-04: confirmação tardia não apresenta sucesso', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.configure('delay', 20, 5500);
  });
  await test.step('Act', async () => {
    await page
      .getByRole('button', { name: 'Travar portas', exact: true })
      .click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('current-command')).toContainText(
      'Veículo não confirmou no prazo',
    );
    const [command] = await vehicleApi.history();
    await expect
      .poll(async () =>
        (await vehicleApi.events(command.id)).some(
          (e) => e.type === 'RESULT_IGNORED',
        ),
      )
      .toBeTruthy();
    await expect(page.getByTestId('door-state')).toHaveText('Destravadas');
    expect((await vehicleApi.inspection()).doorState).toBe('LOCKED');
  });
});

test('NEG-07: queda SSE bloqueia ações sem inventar falha do veículo', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.configure('normal', 900);
    await page
      .getByRole('button', { name: 'Travar portas', exact: true })
      .click();
    await expect(page.getByTestId('current-command')).toContainText(
      'Aguardando confirmação',
    );
  });
  await test.step('Act', async () => {
    await vehicleApi.stream(false);
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('stream-status')).toHaveText('Reconectando');
    await expect(
      page.getByRole('button', { name: 'Travar portas', exact: true }),
    ).toBeDisabled();
    await expect(page.getByTestId('vehicle-connection')).toHaveText('Online');
  });
});

test('NEG-07: reconexão recupera resultado concluído durante a queda', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.configure('normal', 900);
    await page
      .getByRole('button', { name: 'Travar portas', exact: true })
      .click();
    await expect(page.getByTestId('current-command')).toContainText(
      'Aguardando confirmação',
    );
    await vehicleApi.stream(false);
    await expect(page.getByTestId('stream-status')).toHaveText('Reconectando');
    await expect
      .poll(async () => (await vehicleApi.history())[0].status)
      .toBe('CONFIRMED');
  });
  await test.step('Act', async () => {
    await vehicleApi.stream(true);
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('stream-status')).toHaveText(
      'Atualizações conectadas',
    );
    await expect(page.getByTestId('door-state')).toHaveText('Travadas');
  });
});

test('NEG-08: reset remove comando pendente e tarefas antigas', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await vehicleApi.configure('delay', 1200);
    await page
      .getByRole('button', { name: 'Travar portas', exact: true })
      .click();
    await expect(page.getByTestId('current-command')).toContainText(
      'Aguardando confirmação',
    );
  });
  await test.step('Act', async () => {
    await page.getByRole('button', { name: 'Reiniciar sessão' }).click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('current-command')).toContainText(
      'Pronto para o primeiro comando',
    );
    await expect(page.getByTestId('door-state')).toHaveText('Destravadas');
    expect(await vehicleApi.history()).toHaveLength(0);
    expect((await vehicleApi.inspection()).pendingTasks).toBe(0);
  });
});

test('layout mobile mantém controles acessíveis', async ({ page }) => {
  await test.step('Arrange', async () => {
    await page.screenshot({
      path: 'artifacts/dashboard-desktop.png',
      fullPage: true,
    });
  });
  await test.step('Act', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
  });
  await test.step('Assert', async () => {
    await expect(
      page.getByRole('heading', { name: 'Seu veículo. Cada sinal.' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Travar portas', exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: 'artifacts/dashboard-mobile.png',
      fullPage: true,
    });
  });
});

test('SSE antigo ou repetido não sobrescreve estado conhecido', async ({
  page,
}) => {
  await test.step('Arrange', async () => {
    const snapshot = {
      message: 'OK',
      scenario: {
        mode: 'normal',
        executionDelayMs: 350,
        resultDelayMs: 0,
        scenarioVersion: 0,
      },
      streamEpoch: 'test-generation',
      revision: 3,
      occurredAt: new Date().toISOString(),
      vehicle: {
        id: 'vehicle-01',
        name: 'Atlas E1',
        connectionStatus: 'ONLINE',
        knownDoorState: 'LOCKED',
        lastConfirmedAt: null,
      },
      commands: [],
    };
    const stale = {
      ...snapshot,
      revision: 2,
      vehicle: { ...snapshot.vehicle, knownDoorState: 'UNLOCKED' },
    };
    const duplicate = { ...stale, revision: 3 };
    const body =
      'event: state.snapshot\ndata: ' +
      JSON.stringify(snapshot) +
      '\n\nevent: state.updated\ndata: ' +
      JSON.stringify(stale) +
      '\n\nevent: state.updated\ndata: ' +
      JSON.stringify(duplicate) +
      '\n\n';
    await page.route('**/api/vehicles/vehicle-01/stream', (route) =>
      route.fulfill({ status: 200, contentType: 'text/event-stream', body }),
    );
  });
  await test.step('Act', async () => {
    await page.reload();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('door-state')).toHaveText('Travadas');
  });
});

for (const state of ['Travadas', 'Destravadas']) {
  test(
    'RN-10: portas já ' + state.toLowerCase() + ' retornam 409 e toast',
    async ({ page, vehicleApi }) => {
      let count = 0;
      let receivedCount = 0;
      let response: import('@playwright/test').Response;
      await test.step('Arrange', async () => {
        if (state === 'Travadas') {
          await vehicleApi.seedCommand();
          await expect(page.getByTestId('door-state')).toHaveText('Travadas');
        }

        count = (await vehicleApi.history()).length;
        receivedCount = (await vehicleApi.inspection()).receivedCount;
      });
      await test.step('Act', async () => {
        const pending = page.waitForResponse(
          (r) =>
            r.url().endsWith('/commands') && r.request().method() === 'POST',
        );
        await page
          .getByRole('button', {
            name: state === 'Travadas' ? 'Travar portas' : 'Destravar portas',
            exact: true,
          })
          .click();
        response = await pending;
      });
      await test.step('Assert', async () => {
        expect(response.status()).toBe(409);
        expect((await response.json()).message).toBe(
          'As portas já estão ' + state.toLowerCase() + '.',
        );
        await expect(page.getByRole('alert')).toContainText(
          'As portas já estão ' + state.toLowerCase() + '.',
        );
        expect(await vehicleApi.history()).toHaveLength(count);
        expect((await vehicleApi.inspection()).receivedCount).toBe(
          receivedCount,
        );
      });
    },
  );
}

test('toast de erro pode ser dispensado', async ({ page }) => {
  await test.step('Arrange', async () => {
    await page
      .getByRole('button', { name: 'Destravar portas', exact: true })
      .click();
    await expect(page.getByRole('alert')).toBeVisible();
  });
  await test.step('Act', async () => {
    await page.getByRole('button', { name: 'Fechar notificação' }).click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test('controle de falha afeta o carro sem executar comando ao aplicar', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await page.getByLabel('Cenário', { exact: true }).selectOption('failure');
    await page.getByRole('button', { name: 'Aplicar cenário' }).click();
    await expect(page.getByTestId('vehicle-condition')).toHaveText(
      'Falha de execução',
    );
    expect(await vehicleApi.history()).toHaveLength(0);
  });
  await test.step('Act', async () => {
    await page
      .getByRole('button', { name: 'Travar portas', exact: true })
      .click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('current-command')).toContainText(
      'Não foi possível executar',
    );
    await expect(page.getByTestId('door-state')).toHaveText('Destravadas');
    expect((await vehicleApi.inspection()).executionCount).toBe(0);
  });
});

test('controle de atraso impede resposta imediata do carro', async ({
  page,
  vehicleApi,
}) => {
  await test.step('Arrange', async () => {
    await page.getByLabel('Cenário', { exact: true }).selectOption('delay');
    await page.getByLabel('Atraso de execução').fill('1500');
    await page.getByRole('button', { name: 'Aplicar cenário' }).click();
    await expect(page.getByTestId('vehicle-condition')).toHaveText(
      'Resposta com atraso',
    );
    expect(await vehicleApi.history()).toHaveLength(0);
  });
  await test.step('Act', async () => {
    await page
      .getByRole('button', { name: 'Travar portas', exact: true })
      .click();
  });
  await test.step('Assert', async () => {
    await expect(page.getByTestId('current-command')).toContainText(
      'Aguardando confirmação',
    );
    await expect(page.getByTestId('door-state')).toHaveText('Destravadas');
    await expect(page.getByTestId('door-state')).toHaveText('Travadas');
    expect((await vehicleApi.inspection()).executionCount).toBe(1);
  });
});
