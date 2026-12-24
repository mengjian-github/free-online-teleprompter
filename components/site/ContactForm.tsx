"use client";

import { useState } from "react";

type Status = { state: "idle" | "sending" | "sent" | "error"; note: string };

/**
 * The site's own contact form. It posts to this site's Worker
 * (POST /api/_site/contact) and writes the outcome in the status line beside
 * the button, so a visitor always learns whether the message was stored.
 */
export default function ContactForm({ labels }: { labels?: Partial<Labels> }) {
  const t = { ...defaults, ...labels };
  const [status, setStatus] = useState<Status>({ state: "idle", note: "" });

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();

    if (!message) {
      setStatus({ state: "error", note: t.empty });
      return;
    }

    setStatus({ state: "sending", note: t.sending });
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, message }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setStatus({ state: "error", note: body.error ? `${t.failed} ${body.error}` : t.failed });
        return;
      }
      setStatus({ state: "sent", note: t.sent });
      form.reset();
    } catch {
      setStatus({ state: "error", note: t.failed });
    }
  }

  const busy = status.state === "sending";

  return (
    <form className="ss-form" data-shipsite-contact onSubmit={onSubmit} noValidate>
      <div className="ss-field">
        <label className="ss-label" htmlFor="contact-email">
          {t.emailLabel}
        </label>
        <input
          className="ss-input"
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t.emailPlaceholder}
          required
        />
      </div>

      <div className="ss-field">
        <label className="ss-label" htmlFor="contact-message">
          {t.messageLabel}
        </label>
        <textarea
          className="ss-input ss-textarea"
          id="contact-message"
          name="message"
          rows={7}
          placeholder={t.messagePlaceholder}
          required
        />
      </div>

      <div className="ss-form-actions">
        <button className="ss-btn ss-btn-primary" type="submit" aria-busy={busy || undefined}>
          {busy ? t.sendingButton : t.submit}
        </button>
        <p
          className="ss-form-status"
          data-shipsite-status
          role="status"
          aria-live="polite"
          data-state={status.state === "idle" ? undefined : status.state}
        >
          {status.note}
        </p>
      </div>
    </form>
  );
}

type Labels = {
  emailLabel: string;
  emailPlaceholder: string;
  messageLabel: string;
  messagePlaceholder: string;
  submit: string;
  sendingButton: string;
  sending: string;
  sent: string;
  failed: string;
  empty: string;
};

const defaults: Labels = {
  emailLabel: "Your email for the reply",
  emailPlaceholder: "you@example.com",
  messageLabel: "Your message",
  messagePlaceholder: "What happened, which browser you used, and what you expected.",
  submit: "Send message",
  sendingButton: "Sending…",
  sending: "Sending your message…",
  sent: "Message stored. We will reply to the address you left.",
  failed: "The message could not be stored. Please try again.",
  empty: "Write your message before sending.",
};
