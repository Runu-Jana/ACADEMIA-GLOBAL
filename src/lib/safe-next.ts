/**
 * The page to open after signing in, from an untrusted `?next=` value.
 * Only paths on this site are allowed; anything else ("https://evil.example",
 * "//evil.example", "javascript:…") is ignored so a link to our login page can't
 * be used to send someone elsewhere.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/')) return ''
  try {
    const url = new URL(next, 'https://site.invalid')
    return url.origin === 'https://site.invalid' ? url.pathname + url.search + url.hash : ''
  } catch {
    return ''
  }
}
