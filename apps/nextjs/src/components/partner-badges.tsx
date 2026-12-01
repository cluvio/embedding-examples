import type { Translate } from '@/lib/i18n';
import { flag, initials, type Partner } from '@/lib/partners';
import { Icon } from './icons';

export function Avatar({ partner, large = false }: { partner: Partner; large?: boolean }) {
  return (
    <span className={large ? 'avatar avatar-large' : 'avatar'} data-kind={partner.kind} aria-hidden="true">
      {initials(partner)}
    </span>
  );
}

/** "Café · 🇵🇹 Lisbon" */
export function PartnerMeta({ partner, t }: { partner: Partner; t: Translate }) {
  return (
    <span className="partner-meta">
      <span>{t(`kind.${partner.kind}`)}</span>
      <span className="partner-meta-dot" />
      <span>
        <span className="flag">{flag(partner.country)}</span> {partner.city}
      </span>
    </span>
  );
}

export function PartnerChips({ partner, t, localeTag }: { partner: Partner; t: Translate; localeTag: string }) {
  const since = new Intl.DateTimeFormat(localeTag, { month: 'long', year: 'numeric' }).format(new Date(partner.since));
  return (
    <div className="portal-meta">
      <span className="chip">{t(`kind.${partner.kind}`)}</span>
      <span className="chip">
        <span className="flag">{flag(partner.country)}</span> {partner.city}
      </span>
      <span className="chip">
        <Icon name="calendar" width={14} height={14} />
        {t('partner.since', { date: since })}
      </span>
    </div>
  );
}
