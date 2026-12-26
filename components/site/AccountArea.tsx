// The header's account end: what the site knows about the signed-in visitor,
// fetched from the Worker's /api/auth/me. When Google sign-in is not configured
// the Worker says so and the sign-in control stays out of the header — the
// site then offers no account at all, rather than a dead link.
"use client";

import { useEffect, useState } from "react";

type Me = { signed_in: boolean; email?: string | null };

export function AccountArea({ layout = "row" }: { layout?: "row" | "list" }) {
  const [me, setMe] = useState<Me | null>(null);
  const [state, setState] = useState<"loading" | "signed_out" | "signed_in" | "unavailable">(
    "loading"
  );

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((body: Me) => {
        if (!alive) return;
        setMe(body);
        setState(body.signed_in ? "signed_in" : "signed_out");
      })
      .catch(() => {
        if (alive) setState("unavailable");
      });
    return () => {
      alive = false;
    };
  }, []);

  if (state === "loading") {
    return (
      <span className="account-area account-area--loading" aria-hidden="true">
        ·
      </span>
    );
  }

  if (state === "signed_in" && me?.email) {
    const signOut = () => {
      fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).finally(() =>
        setMe({ signed_in: false })
      );
      setState("signed_out");
    };
    return (
      <span className={layout === "list" ? "account-area account-area--list" : "account-area"}>
        <span className="account-area__email" title={me.email}>
          {me.email}
        </span>
        <button type="button" className="account-area__signout" onClick={signOut}>
          Sign out
        </button>
      </span>
    );
  }

  if (state === "unavailable") return null;

  return (
    <span className={layout === "list" ? "account-area account-area--list" : "account-area"}>
      <a className="ss-secondary account-area__signin" href="/api/auth/google/start">
        Sign in with Google
      </a>
    </span>
  );
}
