import type { Partner } from '#lib/partners.ts';

// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  namespace App {
    interface Locals {
      /** The partner in this request's session, resolved once in `hooks.server.ts`. */
      partner: Partner | undefined;
    }
  }
}

export {};
