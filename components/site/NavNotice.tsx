"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

// Plain-words notice for the launch-state redirects the checkout route makes
// when a visitor follows an old checkout link in the browser (no fetch): the
// Worker sends them here instead of answering raw JSON. Free-first launch:
// sign-in and checkout are not open yet, the tool itself needs no account.
function Notice() {
  const params = useSearchParams();
  if (params.get("checkout") === "unavailable") {
    return (
      <aside className="ss-nav-notice" role="status">
        <p>
          Checkout is not open yet — this site launches free, and the teleprompter itself
          needs no account. See the plans below; paid plans stay marked “Coming soon.”
        </p>
        <p>
          <a href="/pricing/#plans">Back to the plans</a>
        </p>
      </aside>
    );
  }
  if (params.get("sign_in") === "required") {
    return (
      <aside className="ss-nav-notice" role="status">
        <p>
          Sign-in is not open yet — the teleprompter is free to use without an account.
        </p>
        <p>
          <a href="/pricing/">Back to pricing</a>
        </p>
      </aside>
    );
  }
  return null;
}

export default function NavNotice() {
  return (
    <Suspense fallback={null}>
      <Notice />
    </Suspense>
  );
}
