/**
 * Turns what Cluvio sends after rebuilding a region's demo organization into what that region's
 * apps are deployed with. Cluvio starts the `demo-rebuilt` workflow with the three new dashboards
 * (Partner portal, Partner deliveries, Partner product) and their sharing links (the embed secret
 * stays with the hosts: a rebuild does not change it).
 *
 *   node tools/demo-config.ts    reads the workflow's inputs from the environment (REGION,
 *                                DASHBOARDS_URL, DASHBOARD_ID, SHARING_TOKEN, REPORTS,
 *                                DELIVERIES_DASHBOARD_ID, DELIVERIES_SHARING_TOKEN,
 *                                PRODUCT_DASHBOARD_ID, PRODUCT_SHARING_TOKEN) and writes `apps`
 *                                and `env` to $GITHUB_OUTPUT, or prints them
 */

import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';

/** The reports a partner invoiced through a head office does not see, by their name in the template. */
export const INVOICE_REPORTS = ['Open invoices', 'Invoices'];

export interface Inputs {
  region: string;
  dashboardsUrl: string;
  dashboardId: string;
  sharingToken: string;
  /** JSON: the portal's reports, `[{ "id": "q694-zrqq-m8jo", "name": "Invoices" }, …]` */
  reports: string;
  deliveriesDashboardId: string;
  deliveriesSharingToken: string;
  productDashboardId: string;
  productSharingToken: string;
}

export interface Stack {
  id: string;
  host: string;
  cluvioRegion: string;
}

export interface Config {
  /** The region's apps, as the deploy workflow's matrix takes them. */
  apps: { app: string; host: 'vercel' | 'fly' }[];
  /** The values every one of them gets. */
  env: Record<string, string>;
}

const PUBLIC_ID = /^[a-z0-9]{4}(-[a-z0-9]{4}){2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function demoConfig(inputs: Inputs, stacks: Stack[]): Config {
  const apps = stacks
    .filter((stack) => stack.cluvioRegion === inputs.region)
    .map((stack) => ({ app: stack.id, host: hostOf(stack) }));
  if (!apps.length) throw new Error(`No app uses the ${JSON.stringify(inputs.region)} region`);

  const url = new URL(inputs.dashboardsUrl);
  if (url.protocol !== 'https:') throw new Error(`The dashboards URL is not https: ${inputs.dashboardsUrl}`);
  for (const id of [inputs.dashboardId, inputs.deliveriesDashboardId, inputs.productDashboardId]) {
    if (!PUBLIC_ID.test(id)) throw new Error(`Not a dashboard id: ${id}`);
  }
  for (const token of [inputs.sharingToken, inputs.deliveriesSharingToken, inputs.productSharingToken]) {
    if (!UUID.test(token)) throw new Error(`Not a sharing token: ${token}`);
  }

  const reports = JSON.parse(inputs.reports) as { id: string; name: string }[];
  const invoices = INVOICE_REPORTS.map((name) => {
    const report = reports.find((candidate) => candidate.name === name);
    if (!report) throw new Error(`The dashboard has no "${name}" report: the template changed, update INVOICE_REPORTS`);
    // An id the apps can't use would deploy them without the invoice reports hidden.
    if (typeof report.id !== 'string' || !PUBLIC_ID.test(report.id)) {
      throw new Error(`Not a report id for "${name}": ${JSON.stringify(report.id)}`);
    }
    return report.id;
  });

  return {
    apps,
    env: {
      CLUVIO_DASHBOARDS_URL: url.origin,
      CLUVIO_DASHBOARD_ID: inputs.dashboardId,
      CLUVIO_SHARING_TOKEN: inputs.sharingToken,
      CLUVIO_INVOICE_REPORTS: invoices.join(','),
      CLUVIO_DELIVERIES_DASHBOARD_ID: inputs.deliveriesDashboardId,
      CLUVIO_DELIVERIES_SHARING_TOKEN: inputs.deliveriesSharingToken,
      CLUVIO_PRODUCT_DASHBOARD_ID: inputs.productDashboardId,
      CLUVIO_PRODUCT_SHARING_TOKEN: inputs.productSharingToken,
    },
  };
}

function hostOf(stack: Stack): 'vercel' | 'fly' {
  if (stack.host === 'Vercel') return 'vercel';
  if (stack.host === 'Fly.io') return 'fly';
  throw new Error(`${stack.id} is hosted on ${stack.host}, which the deploy workflow does not know`);
}

if (import.meta.main) {
  const variable = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
  };
  const { stacks } = JSON.parse(await readFile(path.join(import.meta.dirname, '../shared/stacks.json'), 'utf8')) as {
    stacks: Stack[];
  };
  const config = demoConfig(
    {
      region: variable('REGION'),
      dashboardsUrl: variable('DASHBOARDS_URL'),
      dashboardId: variable('DASHBOARD_ID'),
      sharingToken: variable('SHARING_TOKEN'),
      reports: variable('REPORTS'),
      deliveriesDashboardId: variable('DELIVERIES_DASHBOARD_ID'),
      deliveriesSharingToken: variable('DELIVERIES_SHARING_TOKEN'),
      productDashboardId: variable('PRODUCT_DASHBOARD_ID'),
      productSharingToken: variable('PRODUCT_SHARING_TOKEN'),
    },
    stacks,
  );
  const output = `apps=${JSON.stringify(config.apps)}\nenv=${JSON.stringify(config.env)}\n`;
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, output);
  else process.stdout.write(output);
}
