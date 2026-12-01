import { API_URL } from "@/lib/api/client";

export type OAuthProvider = "google";

const NEXT_KEY = "auth-next";
const PENDING_KEY = "auth-pending";

/**
 * Only same-site paths: anything else (`//evil.com`, `https://…`) falls back
 * to that agency's dashboard. `fallbackSlug` comes from whoever just signed
 * in, since there's no agency to default into otherwise.
 */
export function safeNext(value: string | null | undefined, fallbackSlug: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//"))
    return `/${fallbackSlug}/properties`;
  return value;
}

/** Where to go after signing in: the page the proxy bounced the person from, if any. */
export function readNext(fallbackSlug: string) {
  return safeNext(new URLSearchParams(window.location.search).get("next"), fallbackSlug);
}

/**
 * Social sign-in is a full redirect: the API talks to Google and sends the person
 * back to `/auth/callback` with the session in the URL fragment, or to `/register`
 * if they don't have an account yet. `plan` is the one already picked there.
 */
export function startOAuth(provider: OAuthProvider, plan?: string) {
  // There's no logged-in agency yet to resolve a same-site fallback against,
  // so this only preserves a real `?next=` if the proxy bounced the person
  // here; consumeNext() resolves the final destination once we know who
  // they are.
  try {
    window.sessionStorage.setItem(PENDING_KEY, "1");
    const next = new URLSearchParams(window.location.search).get("next");
    if (next) window.sessionStorage.setItem(NEXT_KEY, next);
  } catch {}
  const query = plan ? `?${new URLSearchParams({ plan })}` : "";
  // External URL (the API), so a full navigation is intended.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = `${API_URL}/api/auth/oauth/${provider}${query}`;
}

/**
 * Whether this tab is the one that went to sign in. A link carrying someone
 * else's session in its fragment must not sign the visitor into that account.
 */
export function consumePendingOAuth() {
  try {
    const pending = window.sessionStorage.getItem(PENDING_KEY);
    window.sessionStorage.removeItem(PENDING_KEY);
    return pending !== null;
  } catch {
    return true;
  }
}

export function consumeNext(fallbackSlug: string) {
  try {
    const value = window.sessionStorage.getItem(NEXT_KEY);
    window.sessionStorage.removeItem(NEXT_KEY);
    return safeNext(value, fallbackSlug);
  } catch {
    return `/${fallbackSlug}/properties`;
  }
}
