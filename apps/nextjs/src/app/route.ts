import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { negotiateLocale } from '@/lib/i18n';

/** `/` goes to the language the browser prefers. */
export function GET(request: NextRequest) {
  redirect(`/${negotiateLocale(request.headers.get('accept-language'))}`);
}
