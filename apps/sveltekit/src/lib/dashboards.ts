import {
  CLUVIO_DASHBOARD_ID,
  CLUVIO_DELIVERIES_DASHBOARD_ID,
  CLUVIO_DELIVERIES_SHARING_TOKEN,
  CLUVIO_PRODUCT_DASHBOARD_ID,
  CLUVIO_PRODUCT_SHARING_TOKEN,
  CLUVIO_SHARING_TOKEN,
} from '$app/env/public';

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

export const LINKS: Record<DashboardName, Link> = {
  portal: { dashboardId: CLUVIO_DASHBOARD_ID, sharingToken: CLUVIO_SHARING_TOKEN },
  deliveries: { dashboardId: CLUVIO_DELIVERIES_DASHBOARD_ID, sharingToken: CLUVIO_DELIVERIES_SHARING_TOKEN },
  product: { dashboardId: CLUVIO_PRODUCT_DASHBOARD_ID, sharingToken: CLUVIO_PRODUCT_SHARING_TOKEN },
};
