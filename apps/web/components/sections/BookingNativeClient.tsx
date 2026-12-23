"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck, Check, ChevronLeft, ChevronRight, Clock, Loader2 } from "lucide-react";
import type { BooxBookingProfile, BooxService } from "@/lib/boox/publicBooking";
import { useInkOnAccent } from "@/lib/color/inkOn";

type Samples = {
  services: { name: string; description?: string; priceCents: number; durationMinutes: number }[];
  depositCents: number;
};

type Props = {
  ownerSlug: string;
  heading?: string;
  ctaLabel: string;
  externalUrl: string;
  samples?: Samples;
};

const DAYS_PER_PAGE = 14;
/** Long menus collapse to this many services until "Show all" is tapped. */
const SERVICES_COLLAPSED = 5;
const SURFACE_BORDER = "color-mix(in srgb, var(--vc-accent, #d4af37) 18%, rgba(255,255,255,0.08))";
const MUTE = "var(--vc-fg-mute, #a8a39a)";
const ACCENT = "var(--vc-accent, #d4af37)";

const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const wallNow = () => {
  const d = new Date();
  return `${isoDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const parseIso = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export type BookedSummary = { service: string; date: string; time: string; minutes: number; business: string };

const storeKey = (slug: string) => `vc-booking:${slug}`;

/** "YYYY-MM-DD" + "HH:mm" (+ minutes) → floating local "YYYYMMDDTHHMMSS" for calendars. */
function calStamp(date: string, time: string, addMinutes = 0) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const dt = new Date(y, m - 1, d, hh, mm + addMinutes);
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
}

export function calendarLinks(b: BookedSummary) {
  const start = calStamp(b.date, b.time);
  const end = calStamp(b.date, b.time, b.minutes || 60);
  const title = `${b.service}${b.business ? ` · ${b.business}` : ""}`;
  const esc = (v: string) => v.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, " ");
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VoidCard//Booking//EN", "BEGIN:VEVENT",
    `UID:${start}-${Math.random().toString(36).slice(2)}@voidcard`,
    `DTSTAMP:${calStamp(new Date().toISOString().slice(0, 10), new Date().toTimeString().slice(0, 5))}`,
    `DTSTART:${start}`, `DTEND:${end}`, `SUMMARY:${esc(title)}`, "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  return {
    ics: `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`,
    google: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${start}/${end}`,
  };
}

function money(cents: number, currency = "usd") {
  let code = (currency || "usd").toUpperCase();
  try { new Intl.NumberFormat("en-US", { style: "currency", currency: code }); } catch { code = "USD"; }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

function duration(min: number) {
  if (!min) return "";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

function time12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
}

function sampleProfile(samples: Samples, ownerSlug: string): BooxBookingProfile {
  return {
    owner: { userName: ownerSlug || "example", name: "", heading: "", logo: null },
    services: samples.services.map((s, i) => ({
      id: `sample-${i}`,
      name: s.name,
      description: s.description ?? "",
      priceCents: s.priceCents,
      durationMinutes: s.durationMinutes,
      category: "",
      isAddon: false,
      image: null,
    })),
    addons: [],
    depositCents: samples.depositCents,
    currency: "usd",
    intervalMinutes: 60,
    rules: { minNoticeHours: 2, maxDaysAhead: 45, cancelWindowHours: 24 },
    openDays: ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    terms: [],
    acceptsBookings: true,
  };
}

/** Deterministic fake availability for example pages: Tue–Sat, 10am–5pm, a few taken. */
function sampleSlots(from: Date, days: number): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    const dow = d.getDay();
    const key = isoDay(d);
    if (dow === 0 || dow === 1) {
      out[key] = [];
      continue;
    }
    const slots: string[] = [];
    for (let h = 10; h < 17; h++) if ((h + d.getDate()) % 4 !== 0) slots.push(`${pad(h)}:00`);
    out[key] = i === 0 ? slots.filter((s) => Number(s.slice(0, 2)) > new Date().getHours() + 2) : slots;
  }
  return out;
}

export function BookingNativeClient({ ownerSlug, heading, ctaLabel, externalUrl, samples }: Props) {
  const isSample = Boolean(samples);
  const slug = ownerSlug.trim();
  const [profile, setProfile] = useState<BooxBookingProfile | null>(samples ? sampleProfile(samples, slug) : null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [showAllServices, setShowAllServices] = useState(false);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [pageStart, setPageStart] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));
  const [slots, setSlots] = useState<Record<string, string[]> | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [customer, setCustomer] = useState({ name: "", email: "", phone: "" });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [notice, setNotice] = useState<"booked" | "cancelled" | "sample" | null>(null);
  const [booked, setBooked] = useState<BookedSummary | null>(null);
  const timesRef = useRef<HTMLDivElement | null>(null);
  const detailsRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  const onAccent = useInkOnAccent(rootRef);

  // Coming back from Stripe.
  useEffect(() => {
    if (isSample || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const next = params.get("booked") === "1" ? "booked" : params.get("booking") === "cancelled" ? "cancelled" : null;
    if (!next) return;
    // With several booking sections on a page, only the one that was booked reacts.
    const target = params.get("bk");
    if (target && target !== slug) return;
    setNotice(next);
    if (next === "booked") {
      try {
        const raw = window.sessionStorage.getItem(storeKey(slug));
        if (raw) setBooked(JSON.parse(raw) as BookedSummary);
        window.sessionStorage.removeItem(storeKey(slug));
      } catch {
        // storage unavailable: show the generic confirmation
      }
    }
    // Show the result where the customer left off, then tidy the URL so a
    // refresh or a shared link doesn't repeat the confirmation.
    window.setTimeout(() => rootRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
    for (const k of ["booked", "appt", "booking", "bk"]) params.delete(k);
    const qs = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
  }, [isSample, slug]);

  useEffect(() => {
    if (isSample || !slug) return;
    let alive = true;
    fetch(`/api/public/booking/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!alive) return;
        if (!res.ok || !body?.services) {
          setLoadError(res.status === 404 ? "not_found" : "unavailable");
          return;
        }
        setProfile(body as BooxBookingProfile);
      })
      .catch(() => alive && setLoadError("unavailable"));
    return () => {
      alive = false;
    };
  }, [isSample, slug]);

  const service: BooxService | undefined = profile?.services.find((s) => s.id === serviceId);
  const addons = useMemo(() => (profile?.addons ?? []).filter((a) => addonIds.includes(a.id)), [profile, addonIds]);
  const fmt = (cents: number) => money(cents, profile?.currency);
  const totalCents = (service?.priceCents ?? 0) + addons.reduce((n, a) => n + a.priceCents, 0);
  const totalMinutes = (service?.durationMinutes ?? 0) + addons.reduce((n, a) => n + a.durationMinutes, 0);

  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setSubmitting(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const slotsRequest = useRef(0);
  const loadSlots = useCallback(
    async (from: Date) => {
      if (!serviceId) return;
      const requestId = ++slotsRequest.current;
      if (isSample) {
        setSlots(sampleSlots(from, DAYS_PER_PAGE));
        return;
      }
      setSlotsLoading(true);
      try {
        const qs = new URLSearchParams({ from: isoDay(from), days: String(DAYS_PER_PAGE), now: wallNow(), service: serviceId });
        const res = await fetch(`/api/public/booking/${encodeURIComponent(slug)}/slots?${qs}`);
        const body = await res.json().catch(() => null);
        // A slower reply for an earlier service/page must not overwrite this one.
        if (requestId !== slotsRequest.current) return;
        setSlots(res.ok && body?.slots ? body.slots : {});
      } catch {
        if (requestId === slotsRequest.current) setSlots({});
      } finally {
        if (requestId === slotsRequest.current) setSlotsLoading(false);
      }
    },
    [isSample, serviceId, slug],
  );

  useEffect(() => {
    if (serviceId) void loadSlots(pageStart);
  }, [serviceId, pageStart, loadSlots]);

  // Pick the first open day automatically so customers see times immediately.
  useEffect(() => {
    if (!slots) return;
    if (date && slots[date]?.length) return;
    const first = Object.keys(slots).find((d) => slots[d]?.length);
    setDate(first ?? null);
    setTime(null);
  }, [slots, date]);

  const daysInView = useMemo(() => Array.from({ length: DAYS_PER_PAGE }, (_, i) => addDays(pageStart, i)), [pageStart]);
  const today = useMemo(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }, []);
  const maxDay = addDays(today, profile?.rules.maxDaysAhead ?? 45);
  const canPrev = pageStart > today;
  const canNext = addDays(pageStart, DAYS_PER_PAGE) <= maxDay;

  const detailsValid =
    customer.name.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(customer.email.trim()) &&
    customer.phone.replace(/\D/g, "").length >= 10;

  async function submit() {
    if (!service || !date || !time || !profile) return;
    setSubmitError(null);
    if (isSample) {
      setNotice("sample");
      return;
    }
    setSubmitting(true);
    try {
      const returnUrl = new URL(window.location.href);
      for (const k of ["booked", "appt", "booking", "bk"]) returnUrl.searchParams.delete(k);
      returnUrl.searchParams.set("bk", slug);
      const res = await fetch(`/api/public/booking/${encodeURIComponent(slug)}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: service.id,
          addonIds,
          date,
          time,
          now: wallNow(),
          customer: { name: customer.name.trim(), email: customer.email.trim(), phone: customer.phone.trim() },
          returnUrl: returnUrl.toString(),
        }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.url) {
        try {
          const summary: BookedSummary = {
            service: service.name + (addons.length ? ` + ${addons.map((a) => a.name).join(", ")}` : ""),
            date,
            time,
            minutes: totalMinutes,
            business: profile.owner.name,
          };
          window.sessionStorage.setItem(storeKey(slug), JSON.stringify(summary));
        } catch {
          // fine — the confirmation just won't repeat the details
        }
        window.location.assign(body.url);
        return;
      }
      if (body?.error === "slot_taken") {
        setTime(null);
        void loadSlots(pageStart);
      }
      setSubmitError(body?.message ?? "Couldn't start checkout. Please try again.");
    } catch {
      setSubmitError("Couldn't reach the booking service. Please try again.");
    }
    setSubmitting(false);
  }

  const shell = (children: React.ReactNode) => (
    <section
      ref={rootRef}
      data-vc-booking
      data-section-type="booking"
      className="relative overflow-hidden rounded-[28px] border px-4 py-5 sm:px-6 sm:py-6"
      style={{
        background:
          "radial-gradient(circle at top left, color-mix(in srgb, var(--vc-accent, #d4af37) 12%, transparent), transparent 36%), linear-gradient(180deg, color-mix(in srgb, var(--vc-bg-2, #141414) 96%, black), color-mix(in srgb, var(--vc-bg, #050505) 98%, transparent))",
        borderColor: SURFACE_BORDER,
        boxShadow: "0 1px 0 rgba(255,255,255,0.05) inset, 0 36px 70px -50px rgba(0,0,0,0.92)",
      }}
    >
      <div className="relative space-y-5">{children}</div>
    </section>
  );

  const title = (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0 space-y-2">
        <div className="flex items-center gap-3">
          <span className="inline-block h-px w-10 rounded-full" style={{ background: "color-mix(in srgb, var(--vc-accent, #d4af37) 72%, transparent)" }} />
          <span className="text-[10px] font-medium uppercase tracking-[0.34em]" style={{ color: ACCENT }}>
            Book online
          </span>
        </div>
        <h3 className="font-display text-[clamp(1.8rem,6vw,2.6rem)] leading-[0.95] tracking-[-0.03em]" style={{ color: "var(--vc-fg, #f4eee2)" }}>
          {heading || ctaLabel || "Book an appointment"}
        </h3>
        {profile && profile.depositCents > 0 && profile.acceptsBookings && profile.services.length > 0 ? (
          <p className="text-xs" style={{ color: MUTE }}>
            {fmt(profile.depositCents)} deposit holds your spot · free cancellation up to {profile.rules.cancelWindowHours}h before
          </p>
        ) : null}
      </div>
      <div className="flex size-14 shrink-0 items-center justify-center rounded-full border" style={{ borderColor: SURFACE_BORDER, background: "rgba(255,255,255,0.03)" }}>
        <CalendarCheck className="size-6" style={{ color: ACCENT }} aria-hidden />
      </div>
    </div>
  );

  if (!slug && !isSample) {
    return shell(
      <>
        {title}
        <p className="text-sm" style={{ color: MUTE }}>
          Add your Boox username to start taking bookings here.
        </p>
      </>,
    );
  }

  if (notice === "booked") {
    return shell(
      <div className="space-y-3 py-4 text-center" role="status">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full" style={{ background: ACCENT }}>
          <Check className="size-7" style={{ color: onAccent }} aria-hidden />
        </div>
        <h3 className="font-display text-3xl" style={{ color: "var(--vc-fg, #f4eee2)" }}>You&apos;re booked</h3>
        {booked ? (
          <p className="text-sm font-semibold" style={{ color: "var(--vc-fg, #f4eee2)" }}>
            {booked.service}
            <span className="block font-normal" style={{ color: MUTE }}>
              {parseIso(booked.date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · {time12(booked.time)}
            </span>
          </p>
        ) : null}
        <p className="mx-auto max-w-sm text-sm" style={{ color: MUTE }}>
          Your deposit went through. A confirmation with a link to reschedule or cancel is on its way to your email.
        </p>
        {booked ? (
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <a
              href={calendarLinks(booked).ics}
              download="appointment.ics"
              className="rounded-full px-4 py-2 text-xs font-semibold"
              style={{ background: ACCENT, color: onAccent }}
            >
              Add to calendar
            </a>
            <a
              href={calendarLinks(booked).google}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border px-4 py-2 text-xs font-semibold"
              style={{ borderColor: SURFACE_BORDER, color: "var(--vc-fg, #f4eee2)" }}
            >
              Google Calendar
            </a>
          </div>
        ) : null}
        <button type="button" onClick={() => { setNotice(null); setBooked(null); }} className="block w-full text-xs underline underline-offset-4" style={{ color: ACCENT }}>
          Book another appointment
        </button>
      </div>,
    );
  }

  if (loadError) {
    return shell(
      <>
        {title}
        <p className="text-sm" style={{ color: MUTE }}>
          {loadError === "not_found" ? "This booking page isn't set up yet." : "Online booking isn't available right now — you can still book on our booking page."}
        </p>
        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center rounded-full px-4 py-3 text-sm font-semibold"
          style={{ background: ACCENT, color: onAccent }}
        >
          Open booking page
        </a>
      </>,
    );
  }

  if (!profile) {
    return shell(
      <>
        {title}
        <div className="space-y-2" aria-busy="true" aria-label="Loading services">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[68px] animate-pulse rounded-2xl" style={{ background: "rgba(255,255,255,0.05)" }} />
          ))}
        </div>
      </>,
    );
  }

  if (!profile.acceptsBookings || profile.services.length === 0) {
    return shell(
      <>
        {title}
        <p className="text-sm" style={{ color: MUTE }}>
          {profile.services.length === 0 ? "No services are listed yet." : "Online booking isn't open yet."}
        </p>
        <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline underline-offset-4" style={{ color: ACCENT }}>
          See the full booking page
        </a>
      </>,
    );
  }

  const stepLabel = (n: number, text: string, done: boolean) => (
    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em]" style={{ color: done ? ACCENT : MUTE }}>
      <span
        className="inline-flex size-5 items-center justify-center rounded-full text-[10px]"
        style={{ background: done ? ACCENT : "rgba(255,255,255,0.08)", color: done ? onAccent : MUTE }}
      >
        {done ? <Check className="size-3" aria-hidden /> : n}
      </span>
      {text}
    </p>
  );

  const slotsForDate = date && slots ? slots[date] ?? [] : [];

  return shell(
    <>
      {title}

      {notice === "cancelled" ? (
        <p className="rounded-2xl border px-4 py-3 text-xs" style={{ borderColor: SURFACE_BORDER, color: MUTE }} role="status">
          Checkout was cancelled — nothing was charged. Your choices are below if you want to try again.
        </p>
      ) : null}

      {/* 1. Service */}
      <div className="space-y-2">
        {stepLabel(1, "Choose a service", Boolean(service))}
        <div className="space-y-2" role="radiogroup" aria-label="Services">
          {(showAllServices || profile.services.length <= SERVICES_COLLAPSED + 1
            ? profile.services
            : profile.services.filter((s, i) => i < SERVICES_COLLAPSED || s.id === serviceId)
          ).map((s) => {
            const active = s.id === serviceId;
            return (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setServiceId(s.id);
                  setTime(null);
                  setNotice(null);
                }}
                className="flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition"
                style={{
                  borderColor: active ? ACCENT : SURFACE_BORDER,
                  background: active ? "color-mix(in srgb, var(--vc-accent, #d4af37) 12%, transparent)" : "rgba(255,255,255,0.025)",
                }}
                data-testid="booking-service"
              >
                {s.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- remote Boox photo, small thumbnail
                  <img src={s.image} alt="" loading="lazy" className="size-11 shrink-0 rounded-xl object-cover" />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold" style={{ color: "var(--vc-fg, #f4eee2)" }}>{s.name}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs" style={{ color: MUTE }}>
                    {s.durationMinutes ? (
                      <>
                        <Clock className="size-3" aria-hidden />
                        {duration(s.durationMinutes)}
                      </>
                    ) : null}
                    {s.description ? <span className="truncate">{s.durationMinutes ? "· " : ""}{s.description}</span> : null}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold" style={{ color: active ? ACCENT : "var(--vc-fg, #f4eee2)" }}>
                  {fmt(s.priceCents)}
                </span>
              </button>
            );
          })}
        </div>
        {!showAllServices && profile.services.length > SERVICES_COLLAPSED + 1 ? (
          <button
            type="button"
            onClick={() => setShowAllServices(true)}
            className="w-full rounded-2xl border px-4 py-2.5 text-xs font-semibold transition"
            style={{ borderColor: SURFACE_BORDER, color: ACCENT }}
          >
            Show all {profile.services.length} services
          </button>
        ) : null}
      </div>

      {/* Add-ons */}
      {service && profile.addons.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em]" style={{ color: MUTE }}>Add-ons (optional)</p>
          <div className="flex flex-wrap gap-2">
            {profile.addons.map((a) => {
              const on = addonIds.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setAddonIds((prev) => (on ? prev.filter((x) => x !== a.id) : [...prev, a.id]))}
                  className="rounded-full border px-3 py-2 text-xs font-medium transition"
                  style={{
                    borderColor: on ? ACCENT : SURFACE_BORDER,
                    background: on ? "color-mix(in srgb, var(--vc-accent, #d4af37) 14%, transparent)" : "transparent",
                    color: on ? ACCENT : "var(--vc-fg, #f4eee2)",
                  }}
                >
                  {on ? "✓ " : "+ "}
                  {a.name} · {fmt(a.priceCents)}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* 2. Date + time */}
      {service ? (
        <div className="space-y-3" ref={timesRef}>
          <div className="flex items-center justify-between gap-2">
            {stepLabel(2, "Pick a time", Boolean(time))}
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!canPrev}
                onClick={() => setPageStart((d) => addDays(d, -DAYS_PER_PAGE) < today ? today : addDays(d, -DAYS_PER_PAGE))}
                className="flex size-8 items-center justify-center rounded-full border disabled:opacity-30"
                style={{ borderColor: SURFACE_BORDER }}
                aria-label="Earlier dates"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                disabled={!canNext}
                onClick={() => setPageStart((d) => addDays(d, DAYS_PER_PAGE))}
                className="flex size-8 items-center justify-center rounded-full border disabled:opacity-30"
                style={{ borderColor: SURFACE_BORDER }}
                aria-label="Later dates"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>
          <p className="text-xs" style={{ color: MUTE }}>
            {daysInView[0].toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </p>
          <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {daysInView.map((d) => {
              const key = isoDay(d);
              const count = slots?.[key]?.length ?? 0;
              const active = key === date;
              const disabled = !slots || count === 0;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setDate(key);
                    setTime(null);
                  }}
                  aria-pressed={active}
                  aria-label={`${d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}${disabled ? ", no times" : `, ${count} times`}`}
                  className="flex w-[54px] shrink-0 snap-start flex-col items-center rounded-2xl border py-2 transition disabled:opacity-35"
                  style={{
                    borderColor: active ? ACCENT : SURFACE_BORDER,
                    background: active ? ACCENT : "rgba(255,255,255,0.025)",
                    color: active ? onAccent : "var(--vc-fg, #f4eee2)",
                  }}
                >
                  <span className="text-[10px] uppercase tracking-wider" style={{ opacity: 0.75 }}>
                    {d.toLocaleDateString(undefined, { weekday: "short" })}
                  </span>
                  <span className="text-lg font-semibold leading-tight">{d.getDate()}</span>
                  <span className="mt-0.5 size-1 rounded-full" style={{ background: count > 0 ? (active ? onAccent : ACCENT) : "transparent" }} />
                </button>
              );
            })}
          </div>
          {submitError && !time ? (
            // e.g. "That time was just taken": the details step is hidden until a new time is picked.
            <p className="rounded-xl border px-3 py-2 text-xs" style={{ borderColor: "rgba(248,113,113,0.45)", color: "#f87171" }} role="alert">
              {submitError}
            </p>
          ) : null}
          {slotsLoading || !slots ? (
            <div className="flex items-center gap-2 py-2 text-xs" style={{ color: MUTE }}>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Finding open times…
            </div>
          ) : date && slotsForDate.length > 0 ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Times">
              {slotsForDate.map((t) => {
                const active = t === time;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setTime(t);
                      setSubmitError(null);
                      window.setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
                    }}
                    className="rounded-xl border px-2 py-2.5 text-sm font-medium transition"
                    style={{
                      borderColor: active ? ACCENT : SURFACE_BORDER,
                      background: active ? ACCENT : "transparent",
                      color: active ? onAccent : "var(--vc-fg, #f4eee2)",
                    }}
                    data-testid="booking-time"
                  >
                    {time12(t)}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="py-2 text-xs" style={{ color: MUTE }}>
              No open times in these two weeks.{" "}
              {canNext ? (
                <button type="button" className="underline underline-offset-4" style={{ color: ACCENT }} onClick={() => setPageStart((d) => addDays(d, DAYS_PER_PAGE))}>
                  Check later dates
                </button>
              ) : null}
            </p>
          )}
        </div>
      ) : null}

      {/* 3. Details + pay */}
      {service && date && time ? (
        <div className="space-y-3" ref={detailsRef}>
          {stepLabel(3, "Your details", detailsValid)}
          <div className="grid gap-2">
            {([
              ["name", "Full name", "text", "name"],
              ["email", "Email", "email", "email"],
              ["phone", "Phone", "tel", "tel"],
            ] as const).map(([key, label, type, auto]) => (
              <label key={key} className="block">
                <span className="sr-only">{label}</span>
                <input
                  type={type}
                  autoComplete={auto}
                  inputMode={type === "tel" ? "tel" : type === "email" ? "email" : undefined}
                  placeholder={label}
                  value={customer[key]}
                  onChange={(e) => setCustomer((c) => ({ ...c, [key]: e.target.value }))}
                  className="w-full rounded-xl border bg-transparent px-4 py-3 text-sm outline-none transition focus:ring-2"
                  style={{ borderColor: SURFACE_BORDER, color: "var(--vc-fg, #f4eee2)", ["--tw-ring-color" as string]: "color-mix(in srgb, var(--vc-accent, #d4af37) 45%, transparent)" }}
                  data-testid={`booking-${key}`}
                />
              </label>
            ))}
          </div>

          <div className="space-y-1.5 rounded-2xl border px-4 py-3 text-sm" style={{ borderColor: SURFACE_BORDER, background: "rgba(255,255,255,0.025)" }}>
            <div className="flex justify-between gap-3">
              <span style={{ color: "var(--vc-fg, #f4eee2)" }}>
                {service.name}
                {addons.length ? ` + ${addons.map((a) => a.name).join(", ")}` : ""}
              </span>
              <span style={{ color: "var(--vc-fg, #f4eee2)" }}>{fmt(totalCents)}</span>
            </div>
            <div className="flex justify-between gap-3 text-xs" style={{ color: MUTE }}>
              <span>
                {parseIso(date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · {time12(time)}
                {totalMinutes ? ` · ${duration(totalMinutes)}` : ""}
              </span>
            </div>
            <div className="flex justify-between gap-3 border-t pt-1.5 text-xs" style={{ borderColor: SURFACE_BORDER, color: MUTE }}>
              <span>Due now (deposit)</span>
              <span className="font-semibold" style={{ color: ACCENT }}>{fmt(profile.depositCents)}</span>
            </div>
            {totalCents > profile.depositCents ? (
              <div className="flex justify-between gap-3 text-xs" style={{ color: MUTE }}>
                <span>Due at appointment</span>
                <span>{fmt(totalCents - profile.depositCents)}</span>
              </div>
            ) : null}
          </div>

          {submitError ? (
            <p className="text-xs" style={{ color: "#f87171" }} role="alert">{submitError}</p>
          ) : null}
          {notice === "sample" ? (
            <p className="text-xs" style={{ color: MUTE }} role="status">
              This is an example booking page — real bookings open once you connect your Boox account.
            </p>
          ) : null}

          <button
            type="button"
            disabled={!detailsValid || submitting}
            onClick={() => void submit()}
            className="flex w-full items-center justify-center gap-2 rounded-full px-4 py-3.5 text-sm font-semibold transition disabled:opacity-40"
            style={{ background: ACCENT, color: onAccent }}
            data-testid="booking-submit"
          >
            {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {submitting ? "Opening secure checkout…" : `Pay ${fmt(profile.depositCents)} deposit & book`}
          </button>
          <p className="text-center text-[11px]" style={{ color: MUTE }}>
            Secure payment by Stripe · Booking managed by Boox
          </p>
        </div>
      ) : null}
    </>,
  );
}
