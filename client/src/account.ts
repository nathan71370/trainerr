/** The server answered that nobody is signed in (`401 {"error":"signed_out","loginUrl":…}`). */
export class SignedOutError extends Error {
  constructor(public loginUrl: string) {
    super('Session expirée, reconnecte-toi.');
    this.name = 'SignedOutError';
  }
}

/** Sign-in page that brings back to `here` afterwards. */
export function loginHref(loginUrl: string, here: string): string {
  return `${loginUrl}?next=${encodeURIComponent(here)}`;
}

/** The current page, as `next` of the sign-in. */
export function currentPage(): string {
  return `${location.pathname}${location.search}${location.hash}`;
}

/** French "de" before a member's name: « de Bob », but « d’Ada » before a vowel. */
export function ofName(name: string): string {
  return /^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? 'd’' : 'de ';
}
