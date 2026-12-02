import {
  test as base,
  expect,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { VehicleApi } from '../clients/vehicle-api';
export { expect } from '@playwright/test';

async function prepare(page: Page, api: VehicleApi) {
  await api.stream(true);
  await api.reset();
  await page.goto('/');
  // Readiness is a setup precondition, not an assertion of the scenario's business result.
  await expect(page.getByTestId('stream-status')).toHaveText(
    'Atualizações conectadas',
  );
}

async function collectEvidence(api: VehicleApi, info: TestInfo) {
  const commands = await api.history();
  const evidence = {
    commands,
    events: await Promise.all(commands.map((c) => api.events(c.id))),
    simulator: await api.inspection(),
  };
  await info.attach('evidencias-api-simulador', {
    body: JSON.stringify(evidence, null, 2),
    contentType: 'application/json',
  });
}

export const test = base.extend<{ vehicleApi: VehicleApi }>({
  vehicleApi: async ({ request }, use) => {
    await use(new VehicleApi(request));
  },
  page: async ({ page, vehicleApi }, use, testInfo) => {
    await base.step('Fixture: preparar ambiente isolado', () =>
      prepare(page, vehicleApi),
    );

    try {
      await use(page);
    } finally {
      try {
        await base.step('Fixture: coletar evidências', () =>
          collectEvidence(vehicleApi, testInfo),
        );
      } finally {
        await vehicleApi.stream(true);
      }
    }
  },
});
