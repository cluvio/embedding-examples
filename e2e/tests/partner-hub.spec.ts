import { expect, test } from '@playwright/test';
import {
  DASHBOARDS,
  decode,
  embedReady,
  HEAD_OFFICE,
  inspectorTab,
  JUNIPER,
  LANTERN,
  MARIGOLD,
  requestToken,
  signInAs,
  TOKEN_TTL,
  tokenClaims,
} from './hub';

test.describe('signing in', () => {
  test('/ goes to the browser’s language', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ locale: 'nl-NL', extraHTTPHeaders: { 'Accept-Language': 'nl-NL,nl;q=0.9' } });
    const page = await context.newPage();
    await page.goto(baseURL!);
    await expect(page).toHaveURL(/\/nl$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
    await context.close();
  });

  test('lists the seven partners, and lands in the partner’s own language', async ({ page }) => {
    await page.goto('/en');
    await expect(page.locator('.partner-card')).toHaveCount(7);
    await signInAs(page, LANTERN);
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(LANTERN.name);
  });

  test('marks the signed-in partner on the sign-in page', async ({ page }) => {
    await signInAs(page, MARIGOLD);
    await page.goto('/en');
    await expect(page.getByRole('button', { name: new RegExp(`^${MARIGOLD.name}`) })).toHaveAttribute('aria-current', 'true');
  });

  test('signing out ends the session', async ({ page }) => {
    await signInAs(page, LANTERN);
    await page.locator('.menu-trigger').first().click();
    await page.locator('.menu-panel').getByRole('button').last().click();
    await page.waitForURL(/\/pt$/);
    await page.goto('/pt/portal');
    await expect(page).toHaveURL(/\/pt$/);
  });
});

test.describe('the token', () => {
  test('is signed for the partner in the session, short-lived, and nothing more', async ({ page }) => {
    await signInAs(page, LANTERN);
    const claims = await tokenClaims(page);
    expect(claims).toMatchObject({ keep_open_after_expiration: true, fixed_parameters: { kettle_partner: LANTERN.id } });
    expect(Object.keys(claims).sort()).toEqual(['exp', 'fixed_parameters', 'iat', 'keep_open_after_expiration', 'sharing_token']);
    expect(Number(claims.exp) - Number(claims.iat)).toBe(TOKEN_TTL);
  });

  test('hides the invoice reports from a partner invoiced centrally', async ({ page }) => {
    await signInAs(page, JUNIPER);
    const claims = await tokenClaims(page);
    expect(claims.fixed_parameters).toEqual({ kettle_partner: JUNIPER.id });
    expect(claims.hidden_reports).toEqual(expect.arrayContaining([expect.any(String)]));
    await expect(page.getByRole('note')).toContainText(JUNIPER.name);
  });

  test('takes the partner from the session, never from the request', async ({ page }) => {
    await signInAs(page, LANTERN);
    const response = await requestToken(page, { body: { partner: MARIGOLD.id, kettle_partner: MARIGOLD.id } });
    expect(response.status).toBe(200);
    expect(response.cacheControl).toContain('no-store');
    const claims = decode(JSON.parse(response.body).token);
    expect(claims.fixed_parameters).toEqual({ kettle_partner: LANTERN.id });
  });

  test('shows a head office every location of its chain, invoices included', async ({ page }) => {
    await signInAs(page, HEAD_OFFICE);
    const claims = await tokenClaims(page);
    expect(claims.fixed_parameters).toEqual({ kettle_chain: HEAD_OFFICE.chain });
    expect(claims).not.toHaveProperty('hidden_reports');
    await expect(page.getByRole('note')).toContainText(HEAD_OFFICE.chain);
  });

  test('is signed for the dashboard asked for, and always fixes a partner or a chain', async ({ page }) => {
    for (const persona of [LANTERN, JUNIPER, HEAD_OFFICE]) {
      await signInAs(page, persona);
      const links = new Set<unknown>();
      for (const dashboard of DASHBOARDS) {
        const response = await requestToken(page, { body: { dashboard, partner: MARIGOLD.id } });
        expect(response.status, `${persona.name}, ${dashboard}`).toBe(200);
        const claims = decode(JSON.parse(response.body).token);
        // Without a fixed partner or chain, the token would show every partner's numbers.
        expect(claims.fixed_parameters, `${persona.name}, ${dashboard}`).toEqual(
          'chain' in persona ? { kettle_chain: persona.chain } : { kettle_partner: persona.id },
        );
        links.add(claims.sharing_token);
      }
      expect(links.size, 'one sharing link per dashboard').toBe(DASHBOARDS.length);
    }
    const unknown = await requestToken(page, { body: { dashboard: 'admin' } });
    expect(unknown.status).toBe(400);
    expect(JSON.parse(unknown.body)).toEqual({ error: 'unknown_dashboard' });
  });

  test('is refused without a session, and never over GET', async ({ page }) => {
    await page.goto('/en');
    const anonymous = await requestToken(page);
    expect(anonymous.status).toBe(401);
    expect(JSON.parse(anonymous.body)).toEqual({ error: 'not_signed_in' });

    await signInAs(page, LANTERN);
    expect((await requestToken(page, { method: 'GET' })).status).toBe(405);
  });
});

test.describe('the embed', () => {
  test('shows the Partner portal in the page’s language and currency', async ({ page }) => {
    await signInAs(page, MARIGOLD);
    const src = new URL((await page.locator('.embed-host iframe').getAttribute('src'))!);
    expect(src.pathname).toMatch(/\/dashboards\/[\w-]+\/shared$/);
    expect(src.searchParams.get('locale')).toBe('de-DE');
    expect(src.searchParams.get('currencySymbol')).toBe('€');
    expect(src.searchParams.get('sharingSecret')).toBeTruthy();

    await embedReady(page);
    const dashboard = page.frameLocator('.embed-host iframe');
    await expect(dashboard.getByText('Your spend')).toBeVisible();
    await expect(dashboard.getByText('What you order')).toBeVisible();
  });

  test('switching partner signs a new token for the other partner', async ({ page }) => {
    await signInAs(page, LANTERN);
    await page.locator('.menu-trigger').first().click();
    await page.locator('.menu-panel').getByRole('button', { name: new RegExp(`^${MARIGOLD.name}`) }).click();
    await page.waitForURL(`**/${MARIGOLD.locale}/portal`);
    expect((await tokenClaims(page)).fixed_parameters).toEqual({ kettle_partner: MARIGOLD.id });
  });

  test('renews the token and hands it to the dashboard', async ({ page }) => {
    await signInAs(page, LANTERN);
    await embedReady(page);
    const first = await tokenClaims(page);
    await expect(page.getByTestId('renewals')).toHaveText('0');

    await page.locator('.renew-button').click();
    await expect(page.getByTestId('renewals')).toHaveText('1');
    await inspectorTab(page, 2).click();
    await expect(page.locator('.event strong', { hasText: 'updateSharingSecret' })).toBeVisible();
    expect((await tokenClaims(page)).iat).toBeGreaterThanOrEqual(first.iat as number);
  });

  test('the Deliveries tab opens Partner deliveries in the same iframe, with a token for its link', async ({ page }) => {
    await signInAs(page, MARIGOLD);
    await embedReady(page);
    const portal = await tokenClaims(page);
    const tabs = page.locator('.dashboard-tabs').getByRole('tab');
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect.poll(async () => (await tokenClaims(page)).sharing_token).not.toBe(portal.sharing_token);
    expect((await tokenClaims(page)).fixed_parameters).toEqual({ kettle_partner: MARIGOLD.id });
    await expect(page.frameLocator('.embed-host iframe').getByText('Recent shipments')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.embed-host iframe')).toHaveCount(1);

    await tabs.nth(0).click();
    await expect.poll(async () => (await tokenClaims(page)).sharing_token).toBe(portal.sharing_token);
  });

  test('host controls drive the dashboard', async ({ page }) => {
    await signInAs(page, LANTERN);
    await embedReady(page);
    await page.locator('.segmented label', { has: page.locator('input[value="previous_4_weeks"]') }).click();
    await inspectorTab(page, 2).click();
    const sent = page.locator('.event', { has: page.locator('strong', { hasText: 'changeParameters' }) });
    await expect(sent.first()).toContainText('previous_4_weeks');
  });

  test('the Code tab shows the server’s signing code', async ({ page }) => {
    await signInAs(page, LANTERN);
    await embedReady(page); // the page has hydrated: the tabs respond
    await inspectorTab(page, 1).click();
    const server = page.getByRole('tabpanel').locator('.code-block').first();
    await expect(server).toContainText(/HS256/);
    await expect(server).toContainText(/kettle_partner/);
  });
});

test.describe('languages', () => {
  for (const [locale, heading] of [
    ['en', 'Welcome back'],
    ['de', 'Willkommen zurück'],
    ['fr', 'Bon retour'],
    ['nl', 'Welkom terug'],
    ['pt', 'Bem-vindo de volta'],
  ] as const) {
    test(`${locale}`, async ({ page }) => {
      await signInAs(page, LANTERN);
      await page.goto(`/${locale}/portal`);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
    });
  }
});

test('on a phone, the embed is as tall as the dashboard and nothing scrolls sideways @phone', async ({ page }) => {
  await signInAs(page, LANTERN);
  await embedReady(page);
  const frame = page.frames().find((candidate) => candidate.url().includes('/shared'))!;
  const iframe = page.locator('.embed-host iframe');
  await expect
    .poll(async () => {
      const content = await frame.evaluate(() => document.querySelector('.grid-stack')!.getBoundingClientRect().height);
      return (await iframe.boundingBox())!.height - content;
    })
    .toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});
