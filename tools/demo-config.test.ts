import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { demoConfig, type Inputs, type Stack } from './demo-config.ts';

const { stacks } = JSON.parse(readFileSync(new URL('../shared/stacks.json', import.meta.url), 'utf8')) as {
  stacks: Stack[];
};

const inputs: Inputs = {
  region: 'eu',
  dashboardsUrl: 'https://dashboards.cluvio.com',
  dashboardId: 'e805-pqzp-g7rq',
  sharingToken: 'c208eb1e-4649-45a3-b8ff-4a094bda4249',
  reports: JSON.stringify([
    { id: 'aaaa-bbbb-cccc', name: 'Spend' },
    { id: 'p4ex-z9kr-m8nd', name: 'Invoices' },
    { id: 'q694-zrqq-m8jo', name: 'Open invoices' },
  ]),
  deliveriesDashboardId: 'wm73-pe8p-0qv9',
  deliveriesSharingToken: '538f3234-405d-4775-af7b-1732296f2ef4',
  productDashboardId: 'nwxk-yoe6-0lo5',
  productSharingToken: '66aaf71f-069e-405c-ab6a-b3adf3182f04',
};

test("a region's apps get its three dashboards, their links and the invoice reports", () => {
  assert.deepEqual(demoConfig(inputs, stacks), {
    apps: [
      { app: 'nextjs', host: 'vercel' },
      { app: 'django', host: 'fly' },
    ],
    env: {
      CLUVIO_DASHBOARDS_URL: 'https://dashboards.cluvio.com',
      CLUVIO_DASHBOARD_ID: 'e805-pqzp-g7rq',
      CLUVIO_SHARING_TOKEN: 'c208eb1e-4649-45a3-b8ff-4a094bda4249',
      CLUVIO_INVOICE_REPORTS: 'q694-zrqq-m8jo,p4ex-z9kr-m8nd',
      CLUVIO_DELIVERIES_DASHBOARD_ID: 'wm73-pe8p-0qv9',
      CLUVIO_DELIVERIES_SHARING_TOKEN: '538f3234-405d-4775-af7b-1732296f2ef4',
      CLUVIO_PRODUCT_DASHBOARD_ID: 'nwxk-yoe6-0lo5',
      CLUVIO_PRODUCT_SHARING_TOKEN: '66aaf71f-069e-405c-ab6a-b3adf3182f04',
    },
  });
  assert.deepEqual(
    demoConfig({ ...inputs, region: 'us' }, stacks).apps.map(({ app }) => app),
    ['sveltekit', 'rails'],
  );
});

test('refuses what it cannot deploy', () => {
  assert.throws(() => demoConfig({ ...inputs, region: 'ap' }, stacks), /No app uses/);
  assert.throws(() => demoConfig({ ...inputs, dashboardsUrl: 'http://dashboards.cluvio.com' }, stacks), /not https/);
  assert.throws(() => demoConfig({ ...inputs, dashboardId: '1234' }, stacks), /Not a dashboard id/);
  assert.throws(() => demoConfig({ ...inputs, sharingToken: 'x; rm -rf /' }, stacks), /Not a sharing token/);
  assert.throws(() => demoConfig({ ...inputs, deliveriesDashboardId: '' }, stacks), /Not a dashboard id/);
  assert.throws(() => demoConfig({ ...inputs, productDashboardId: 'nwxk-yoe6' }, stacks), /Not a dashboard id/);
  assert.throws(() => demoConfig({ ...inputs, deliveriesSharingToken: 'deliveries' }, stacks), /Not a sharing token/);
  assert.throws(() => demoConfig({ ...inputs, productSharingToken: '$(id)' }, stacks), /Not a sharing token/);
  assert.throws(() => demoConfig({ ...inputs, reports: '[]' }, stacks), /no "Open invoices" report/);
  for (const id of [undefined, '', 'q694,zrqq', 42]) {
    const reports = JSON.stringify([{ id, name: 'Open invoices' }, { id: 'p4ex-z9kr-m8nd', name: 'Invoices' }]);
    assert.throws(() => demoConfig({ ...inputs, reports }, stacks), /Not a report id for "Open invoices"/);
  }
});
