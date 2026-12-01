"use client";

import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AuthHeading } from "@/components/auth/form-parts";
import type { AuthResponse } from "@/lib/api/auth";
import { consumeNext, consumePendingOAuth } from "@/lib/auth/oauth";
import { setSession } from "@/lib/auth/session";

// The API sends the person back here after Google, with the session in
// the URL fragment (`#accessToken=…&refreshToken=…&user=<base64 JSON>`) or a
// failure code in the query (`?error=…`). The fragment never reaches any server.
const FAILURES = ["cancelled", "unavailable", "failed", "inactive", "unverified", "use_password"] as const;

type ErrorKey = "missing" | "unreadable" | `errors.${(typeof FAILURES)[number]}`;

function readAuth(): { auth: AuthResponse } | { errorKey: ErrorKey } {
  const failure = new URLSearchParams(window.location.search).get("error");
  // Only known codes get their own text: the query is anyone's to write.
  if (failure)
    return { errorKey: `errors.${FAILURES.find((code) => code === failure) ?? "failed"}` };

  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const accessToken = fragment.get("accessToken");
  const refreshToken = fragment.get("refreshToken");
  const encoded = fragment.get("user");
  if (!accessToken || !refreshToken || !encoded)
    return { errorKey: "missing" };

  try {
    const bytes = Uint8Array.from(
      window.atob(encoded.replace(/-/g, "+").replace(/_/g, "/")),
      (char) => char.charCodeAt(0),
    );
    const user = JSON.parse(new TextDecoder().decode(bytes));
    return { auth: { accessToken, refreshToken, user } };
  } catch {
    return { errorKey: "unreadable" };
  }
}

export default function OAuthCallbackPage() {
  const t = useTranslations("auth.callback");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  // The fragment is read once: development runs effects twice.
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const result = readAuth();
    const expected = consumePendingOAuth();
    if ("errorKey" in result || !expected) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(t("errorKey" in result ? result.errorKey : "errors.failed"));
      return;
    }
    setSession(result.auth);
    // Take the tokens out of the address bar before moving on.
    window.history.replaceState(null, "", window.location.pathname);
    router.replace(consumeNext(result.auth.user.agencySlug));
  }, [router, t]);

  if (error) {
    return (
      <div className="flex flex-col items-start gap-6">
        <AuthHeading title={t("failedTitle")} text={error} />
        <Link
          href="/login"
          className="inline-flex h-12 items-center rounded-lg bg-forest px-6 font-semibold text-paper outline-none transition-colors hover:bg-forest-deep focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
        >
          {t("retry")}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 text-quiet" role="status">
      <LoaderCircle className="size-5 animate-spin" />
      {t("loading")}
    </div>
  );
}
