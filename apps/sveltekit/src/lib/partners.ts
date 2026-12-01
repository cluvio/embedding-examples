import partners from './data/partners.json' with { type: 'json' };
import type { Locale } from './i18n.ts';

export type PartnerKind = 'cafe' | 'office' | 'grocer' | 'chain';

export interface Partner {
  /**
   * The partner's id in Kettle & Beancounter's data: the dashboard's `kettle_partner` filter value.
   * A head office has an id of this app's own: its token fixes `kettle_chain` instead.
   */
  id: number;
  name: string;
  kind: PartnerKind;
  city: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  /** The language the partner signs in with. */
  locale: Locale;
  /** ISO 4217. */
  currency: string;
  /** ISO 8601 date. */
  since: string;
  /** Invoices go to the chain's head office, so the token hides the invoice reports. */
  invoicedCentrally: boolean;
  /** A head office's chain, the dashboard's `kettle_chain` filter value: it sees every location. */
  chain?: string;
}

export const PARTNERS = partners as Partner[];

export function findPartner(id: unknown): Partner | undefined {
  return PARTNERS.find((partner) => partner.id === Number(id));
}

export function initials(partner: Partner): string {
  return partner.name
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
}

/** The country's flag emoji, from its two regional indicator symbols. */
export function flag(country: string): string {
  return String.fromCodePoint(...[...country.toUpperCase()].map((char) => 0x1f1a5 + char.charCodeAt(0)));
}
