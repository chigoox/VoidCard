"use client";

import { useEffect, useState } from "react";

type Status =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "ok"; name: string; services: number; ready: boolean; deposit: number }
  | { kind: "missing" }
  | { kind: "error" };

const SLUG_RE = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Live check of the Boox username typed in the booking section, so owners
 * know right away whether bookings will work on their page.
 */
export function BooxConnectionStatus({ slug }: { slug: string }) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const value = slug.trim();

  useEffect(() => {
    if (!value || !SLUG_RE.test(value)) {
      setStatus({ kind: "idle" });
      return;
    }
    setStatus({ kind: "checking" });
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/public/booking/${encodeURIComponent(value)}`, { signal: controller.signal });
        if (res.status === 404) return setStatus({ kind: "missing" });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.owner) return setStatus({ kind: "error" });
        setStatus({
          kind: "ok",
          name: body.owner.name || value,
          services: Array.isArray(body.services) ? body.services.length : 0,
          ready: Boolean(body.acceptsBookings),
          deposit: Number(body.depositCents) || 0,
        });
      } catch (e) {
        if ((e as Error)?.name !== "AbortError") setStatus({ kind: "error" });
      }
    }, 500);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [value]);

  if (status.kind === "idle") return null;
  const base = "mt-1 flex items-start gap-2 rounded-card border px-3 py-2 text-xs";
  if (status.kind === "checking") {
    return <p className={`${base} border-onyx-800 text-ivory-mute`} role="status">Checking Boox…</p>;
  }
  if (status.kind === "missing") {
    return (
      <p className={`${base} border-danger/40 text-danger`} role="status" data-testid="boox-status">
        No Boox account uses “{value}”. Check the spelling — it&apos;s the name in your Boox link (booxlit.com/<b>name</b>).
      </p>
    );
  }
  if (status.kind === "error") {
    return (
      <p className={`${base} border-onyx-800 text-ivory-mute`} role="status" data-testid="boox-status">
        Couldn&apos;t reach Boox right now. Your page will still try to load bookings for visitors.
      </p>
    );
  }
  const problems: string[] = [];
  if (status.services === 0) problems.push("add at least one service");
  if (!status.ready) problems.push(status.deposit < 50 ? "set a deposit and connect payouts (Stripe)" : "connect payouts (Stripe)");
  return (
    <p
      className={`${base} ${problems.length ? "border-gold/40 text-ivory-dim" : "border-emerald-500/40 text-emerald-300"}`}
      role="status"
      data-testid="boox-status"
    >
      <span aria-hidden>{problems.length ? "!" : "✓"}</span>
      <span>
        Connected to <b className="text-ivory">{status.name}</b> · {status.services} service{status.services === 1 ? "" : "s"}.
        {problems.length ? ` To take bookings here, ${problems.join(" and ")} in your Boox dashboard.` : " Bookings are live on your page."}
      </span>
    </p>
  );
}
