import { expect, type Page } from '@playwright/test';

export const LANTERN = { id: 10089, name: 'Lantern Coffee House', locale: 'pt' };
export const MARIGOLD = { id: 10132, name: 'Marigold Grocers', locale: 'de' };
export const JUNIPER = { id: 20400, name: 'Juniper & Rye — Paris 1', locale: 'fr' };
export const HEAD_OFFICE = { id: 20000, name: 'Juniper & Rye — Head office', locale: 'fr', chain: 'Juniper & Rye' };

export const DASHBOARDS = ['portal', 'deliveries', 'product'] as const;

export const TOKEN_TTL = Number(process.env.TOKEN_TTL ?? 300);

/** Signs in from the English sign-in page and waits for the portal. */
export async function signInAs(page: Page, partner: { name: string; locale: string }) {
  await page.goto('/en');
  await page.getByRole('button', { name: new RegExp(`^${escape(partner.name)}`) }).click();
  await page.waitForURL(`**/${partner.locale}/portal`);
}

/** The inspector's tabs (Token, Code, Events), not the dashboard tabs above the embed. */
export function inspectorTab(page: Page, index: number) {
  return page.locator('.inspector').getByRole('tab').nth(index);
}

/** The claims of the token the page shows in its inspector. */
export async function tokenClaims(page: Page): Promise<Record<string, unknown>> {
  const payload = page.getByTestId('token-payload');
  await expect(payload).toContainText('sharing_token');
  return JSON.parse((await payload.textContent())!);
}

export async function embedReady(page: Page) {
  await expect(page.locator('.embed-card')).toHaveAttribute('data-state', 'ready', { timeout: 45_000 });
}

/**
 * Calls the token endpoint from inside the page, as the page itself would, with the CSRF token the
 * Django and Rails apps put in a meta tag.
 */
export function requestToken(page: Page, init: { method?: string; body?: unknown } = {}) {
  return page.evaluate(async ({ method = 'POST', body }) => {
    const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    const response = await fetch('/api/embed-token', {
      method,
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, 'X-CSRFToken': csrf },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, cacheControl: response.headers.get('cache-control'), body: await response.text() };
  }, init);
}

export function decode(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString('utf8'));
}

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
