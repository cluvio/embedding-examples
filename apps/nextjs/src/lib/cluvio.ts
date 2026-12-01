/**
 * The three dashboards the Hub embeds, each through a sharing link of its own: a token is signed
 * for one link, so the page asks for one per dashboard it opens.
 */
export const DASHBOARDS = ['portal', 'deliveries', 'product'] as const;
export type DashboardName = (typeof DASHBOARDS)[number];

export function isDashboard(value: unknown): value is DashboardName {
  return DASHBOARDS.includes(value as DashboardName);
}

/** A sharing link: the dashboard it opens and its token. Neither is secret. */
export interface Link {
  dashboardId: string;
  sharingToken: string;
}

/** The non-secret half of the Cluvio configuration: what the page needs to create the iframe. */
export interface EmbedConfig {
  dashboardsUrl: string;
  links: Record<DashboardName, Link>;
}

/** The environment variables' prefix for each dashboard: CLUVIO_DASHBOARD_ID, CLUVIO_DELIVERIES_DASHBOARD_ID… */
const PREFIX: Record<DashboardName, string> = {
  portal: 'CLUVIO',
  deliveries: 'CLUVIO_DELIVERIES',
  product: 'CLUVIO_PRODUCT',
};

export function link(dashboard: DashboardName): Link {
  return {
    dashboardId: required(`${PREFIX[dashboard]}_DASHBOARD_ID`),
    sharingToken: required(`${PREFIX[dashboard]}_SHARING_TOKEN`),
  };
}

export function embedConfig(): EmbedConfig {
  return {
    dashboardsUrl: process.env.CLUVIO_DASHBOARDS_URL ?? 'https://dashboards.cluvio.com',
    links: { portal: link('portal'), deliveries: link('deliveries'), product: link('product') },
  };
}

export function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; see .env.example`);
  return value;
}
