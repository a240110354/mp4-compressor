"use client";

// The contact form: the one control that talks to the Worker. It posts to
// /api/_site/contact (the site's Worker stores the message in D1), keeps the
// typed text on any failure, and reports every state in a live region —
// sending, sent, and the failure cases (offline, rejected address, rate
// limit) — so the visitor always knows what happened to their message.
import { useState, type FormEvent } from "react";
import type { UiStrings } from "../../lib/ui-strings";

type ContactState = "idle" | "sending" | "sent" | "error";

export default function ContactForm({ t }: { t: UiStrings }) {
  const [state, setState] = useState<ContactState>("idle");
  const [note, setNote] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!email || !message) {
      setState("error");
      setNote(t.formError);
      return;
    }
    setState("sending");
    setNote(t.formSending);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, message }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (response.ok) {
        setState("sent");
        setNote(t.formThanks);
        form.reset();
        return;
      }
      setState("error");
      setNote(body.error === "invalid_email" ? t.formEmailBad : t.formError);
    } catch {
      setState("error");
      setNote(t.formError);
    }
  }

  return (
    <form className="ss-form" data-shipsite-contact onSubmit={onSubmit}>
      <div className="ss-form-field">
        <label htmlFor="contact-email">{t.formEmail}</label>
        <input
          id="contact-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={t.formEmailPh}
          aria-describedby="contact-status"
        />
      </div>
      <div className="ss-form-field">
        <label htmlFor="contact-message">{t.formMessage}</label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          required
          placeholder={t.formMessagePh}
          aria-describedby="contact-status"
        />
      </div>
      <button className="ss-primary ss-form-send" type="submit" disabled={state === "sending"}>
        {state === "sending" ? t.formSending : t.formSend}
      </button>
      <p
        id="contact-status"
        className={`ss-form-status${state === "sent" ? " is-ok" : state === "error" ? " is-error" : ""}`}
        data-shipsite-status
        role="status"
        aria-live="polite"
      >
        {note}
      </p>
    </form>
  );
}
