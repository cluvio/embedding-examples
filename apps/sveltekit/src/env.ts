import { defineEnvVars } from '@sveltejs/kit/env';

/** Rejects a missing or empty value, naming the variable. */
function required(name: string) {
  return (value: string | undefined): string => {
    if (!value) throw new Error(`${name} is not set; see .env.example`);
    return value;
  };
}

/*
 * The app's configuration, validated when the server starts. `public` values may reach the
 * browser (`$app/env/public`); the rest can only be imported by server code (`$app/env/private`),
 * and importing them anywhere else fails the build.
 */
export const variables = defineEnvVars({
  CLUVIO_DASHBOARDS_URL: {
    public: true,
    description: "Where the organization's sharing links are served.",
    schema: (value) => value || 'https://dashboards.cluvio.com',
  },
  CLUVIO_DASHBOARD_ID: {
    public: true,
    description: 'The Partner portal dashboard.',
    schema: required('CLUVIO_DASHBOARD_ID'),
  },
  CLUVIO_SHARING_TOKEN: {
    public: true,
    description: "The sharing link's token. Not a secret: useless without a signed token.",
    schema: required('CLUVIO_SHARING_TOKEN'),
  },
  CLUVIO_DELIVERIES_DASHBOARD_ID: {
    public: true,
    description: 'The Partner deliveries dashboard, which the Deliveries tab opens.',
    schema: required('CLUVIO_DELIVERIES_DASHBOARD_ID'),
  },
  CLUVIO_DELIVERIES_SHARING_TOKEN: {
    public: true,
    description: "Partner deliveries' own sharing link's token.",
    schema: required('CLUVIO_DELIVERIES_SHARING_TOKEN'),
  },
  CLUVIO_PRODUCT_DASHBOARD_ID: {
    public: true,
    description: 'The Partner product dashboard, which a drill-down from the portal opens.',
    schema: required('CLUVIO_PRODUCT_DASHBOARD_ID'),
  },
  CLUVIO_PRODUCT_SHARING_TOKEN: {
    public: true,
    description: "Partner product's own sharing link's token. The portal's link must not grant it.",
    schema: required('CLUVIO_PRODUCT_SHARING_TOKEN'),
  },
  CLUVIO_EMBED_SECRET: {
    description: "The organization's embed secret. Signs the tokens; never leaves the server.",
    schema: required('CLUVIO_EMBED_SECRET'),
  },
  CLUVIO_INVOICE_REPORTS: {
    description: 'Report ids hidden from partners invoiced through a head office.',
    schema: (value) =>
      (value ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
  },
  CLUVIO_TOKEN_TTL: {
    description: 'How long a signed token lives, in seconds.',
    schema: (value) => {
      const ttl = Number(value || 300);
      if (!Number.isInteger(ttl) || ttl <= 0) throw new Error('CLUVIO_TOKEN_TTL must be a positive number of seconds');
      return ttl;
    },
  },
  SESSION_SECRET: {
    description: 'Signs the session cookie.',
    schema: required('SESSION_SECRET'),
  },
});
