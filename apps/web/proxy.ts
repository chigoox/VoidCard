import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createAdminClient } from "./lib/supabase/admin";
import { getCookieDomain } from "./lib/supabase/cookie-domain";
import { buildCsp, cspHeaderName, generateNonce, REPORT_TO_HEADER } from "./lib/csp";
import { ONBOARDING_COOKIE, ONBOARDING_TOTAL_STEPS } from "./lib/onboarding-constants";

const PUBLIC_ROUTES = [
  /^\/$/,
  /^\/login$/,
  /^\/signup$/,
  /^\/auth(\/.*)?$/,
  /^\/domain-not-found$/,
  /^\/try$/,
  /^\/pricing$/,
  /^\/shop(\/.*)?$/,
  /^\/billing(\/.*)?$/,
  /^\/discover$/,
  /^\/exchange(\/.*)?$/,
  /^\/contact$/,
  /^\/customers$/,
  /^\/examples(\/[\w-]+)?$/,
  /^\/press$/,
  /^\/roadmap$/,
  /^\/why-voidcard$/,
  /^\/terms$/,
  /^\/privacy$/,
  /^\/changelog$/,
  /^\/docs(\/.*)?$/,
  /^\/legal(\/.*)?$/,
  /^\/trust$/,
  /^\/c\/.+/,
  /^\/s\/.+/,
  /^\/u\/.+/,
  // Public API surfaces use their own auth, captcha, or shared-secret checks.
  /^\/api\/(analytics|cron|discover|lead-forms|stripe|short|public|v1|test|auth|security|wallet|consent)(\/.*)?$/,
  // Store sections load active products client-side for every visitor.
  /^\/api\/seller\/products$/,
  /^\/embed\.js$/,
  // First-party static media (designed-template banners, marketing photos).
  /^\/(showcase|marketing|icons)(\/[\w-]+)*\/[\w.-]+$/,
  /^\/og\/.*/,
  /^\/_next\/.*/,
  /^\/\.well-known\/.*/,
  /^\/(favicon\.(?:ico|svg)|robots\.txt|sitemap.*\.xml|manifest\.webmanifest|sw\.js|og-default\.(?:png|svg)|llms\.txt|ai\.txt)$/,
  /^\/ai-policy$/,
  /^\/offline$/,
];

const CANONICAL_SITE_ROUTES = [
  /^\/login$/,
  /^\/signup$/,
  /^\/auth(\/.*)?$/,
  /^\/onboarding$/,
  /^\/admin(\/.*)?$/,
  /^\/(dashboard|edit|links|insights|account|cards|contacts|profiles|settings|share|team|variants|orders|fonts)(\/.*)?$/,
];

// Routes that require completed onboarding. /onboarding, /account, /settings,
// /api, /_next, /share are intentionally excluded so users can still log out,
// finish setup, or access shared assets.
const ONBOARDING_GATED_ROUTES = [
  /^\/dashboard(\/.*)?$/,
  /^\/edit(\/.*)?$/,
  /^\/links(\/.*)?$/,
  /^\/insights(\/.*)?$/,
  /^\/cards(\/.*)?$/,
  /^\/contacts(\/.*)?$/,
  /^\/profiles(\/.*)?$/,
  /^\/team(\/.*)?$/,
  /^\/variants(\/.*)?$/,
  /^\/orders(\/.*)?$/,
];

function isOnboardingGated(pathname: string) {
  return ONBOARDING_GATED_ROUTES.some((re) => re.test(pathname));
}

// Every top-level route that exists in app/. Anything else is an unknown URL:
// let Next render the 404 page instead of bouncing visitors to /login.
const KNOWN_ROOTS = new Set([
  "account", "cards", "contacts", "dashboard", "edit", "fonts", "insights", "links", "onboarding",
  "orders", "profiles", "settings", "share", "team", "variants", "admin", "api", "actions", "auth",
  "billing", "c", "embed", "exchange", "s", "u", "discover", "docs", "legal",
]);

function isUnknownRoute(pathname: string) {
  const root = pathname.split("/")[1] ?? "";
  return root !== "" && !root.includes(".") && !KNOWN_ROOTS.has(root) && !isPublic(pathname);
}

function isPublic(pathname: string) {
  return PUBLIC_ROUTES.some((re) => re.test(pathname));
}

function isCanonicalSiteRoute(pathname: string) {
  return CANONICAL_SITE_ROUTES.some((re) => re.test(pathname));
}

function applySecurityHeaders(res: NextResponse, nonce: string) {
  const csp = buildCsp(nonce);
  res.headers.set(cspHeaderName(), csp);
  res.headers.set("Report-To", REPORT_TO_HEADER);
  res.headers.set("x-nonce", nonce);
}

function siteHost() {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://vcard.ed5enterprise.com").hostname.toLowerCase();
  } catch {
    return "vcard.ed5enterprise.com";
  }
}

function siteOrigin() {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://vcard.ed5enterprise.com").origin;
  } catch {
    return "https://vcard.ed5enterprise.com";
  }
}

function normalizeRequestHost(rawHost: string | null) {
  return (rawHost ?? "").split(":", 1)[0].trim().toLowerCase();
}

function isMissingTableError(error: { message?: string | null; code?: string | null } | null | undefined) {
  const message = error?.message?.toLowerCase() ?? "";
  return error?.code === "PGRST205" || message.includes("schema cache") || message.includes("could not find the table");
}

function isCustomDomainCandidate(host: string) {
  if (!host) return false;
  if (host === siteHost()) return false;
  if (host === "localhost" || host === "127.0.0.1") return false;
  if (host.endsWith(".vercel.app")) return false;
  return true;
}

function isCustomDomainBypassPath(pathname: string) {
  return (
    pathname === "/domain-not-found" ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/.well-known/") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/robots.txt" ||
    pathname === "/sw.js" ||
    pathname === "/ai.txt" ||
    pathname === "/llms.txt" ||
    pathname.startsWith("/sitemap")
  );
}

async function lookupCustomDomainUsername(hostname: string) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;

  try {
    const admin = createAdminClient();
    const { data: domain } = await admin
      .from("vcard_custom_domains")
      .select("user_id")
      .eq("hostname", hostname)
      .eq("status", "active")
      .maybeSingle();

    if (!domain?.user_id) return null;

    const { data: profile, error: profileError } = await admin
      .from("vcard_profile_ext")
      .select("username, published")
      .eq("user_id", domain.user_id)
      .maybeSingle();

    if (isMissingTableError(profileError)) {
      const { data: sharedProfile } = await admin.from("profiles").select("username").eq("id", domain.user_id).maybeSingle();
      return typeof sharedProfile?.username === "string" ? sharedProfile.username : null;
    }

    if (profileError) return null;

    return profile?.published === true && typeof profile.username === "string" ? profile.username : null;
  } catch {
    return null;
  }
}

// Mirrors getOnboardingStep() in lib/onboarding: a missing row or unreadable
// column counts as complete so legacy/imported users are not forced through the wizard.
async function lookupOnboardingStep(userId: string) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("vcard_profile_ext")
      .select("onboarding_state")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) return ONBOARDING_TOTAL_STEPS;
    const raw = (data.onboarding_state as { step?: number } | null)?.step;
    if (typeof raw !== "number" || Number.isNaN(raw)) return 0;
    return Math.max(0, Math.min(ONBOARDING_TOTAL_STEPS, Math.floor(raw)));
  } catch {
    return null;
  }
}

export async function proxy(req: NextRequest) {
  // Per-request CSP nonce — exposed to RSC via x-nonce request header so
  // server components can read it from `headers()` and pass to <Script nonce>.
  const nonce = generateNonce();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);

  const pathname = req.nextUrl.pathname;
  const host = normalizeRequestHost(req.headers.get("host"));

  if (isCustomDomainCandidate(host) && isCanonicalSiteRoute(pathname)) {
    const canonicalUrl = new URL(`${pathname}${req.nextUrl.search}`, siteOrigin());
    const redirect = NextResponse.redirect(canonicalUrl);
    applySecurityHeaders(redirect, nonce);
    return redirect;
  }

  if (isCustomDomainCandidate(host) && !isCustomDomainBypassPath(pathname)) {
    const username = await lookupCustomDomainUsername(host);
    const url = req.nextUrl.clone();
    url.pathname = username ? `/u/${username}` : "/domain-not-found";
    const rewrite = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    applySecurityHeaders(rewrite, nonce);
    return rewrite;
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  applySecurityHeaders(res, nonce);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (toSet: { name: string; value: string; options?: import("@supabase/ssr").CookieOptions }[]) => {
          for (const { name, value, options } of toSet) {
            res.cookies.set(name, value, {
              ...options,
              domain: getCookieDomain(options?.domain, req.headers.get("x-forwarded-host") ?? req.headers.get("host")),
              sameSite: "lax",
              secure: process.env.NODE_ENV === "production",
            });
          }
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  if (!user && !isPublic(pathname) && !isUnknownRoute(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    // Preserve search params (e.g. cardId from NFC tap) so they survive the login round-trip.
    url.searchParams.set("next", pathname + req.nextUrl.search);
    const loginRedirect = NextResponse.redirect(url);
    // Carry any refreshed auth cookies (set on `res` by the Supabase client) forward
    // so the browser has the latest tokens even when redirected to /login.
    for (const cookie of res.cookies.getAll()) {
      loginRedirect.cookies.set(cookie);
    }
    return loginRedirect;
  }

  if (user && isOnboardingGated(pathname)) {
    const onbCookie = req.cookies.get(ONBOARDING_COOKIE)?.value;
    let completed = onbCookie ? Number.parseInt(onbCookie, 10) >= ONBOARDING_TOTAL_STEPS : false;
    if (!completed) {
      // The cookie is only a hint and is missing on new browsers/devices, so
      // confirm against the database before sending the user to the wizard.
      const step = await lookupOnboardingStep(user.id);
      if (step === null) {
        // Lookup unavailable: let the request through (matching the fail-open
        // default in lib/onboarding) instead of bouncing to /onboarding, which
        // would redirect straight back here and loop.
        completed = true;
      } else if (step >= ONBOARDING_TOTAL_STEPS) {
        completed = true;
        res.cookies.set(ONBOARDING_COOKIE, String(ONBOARDING_TOTAL_STEPS), {
          path: "/",
          httpOnly: false,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          maxAge: 60 * 60 * 24 * 365,
        });
      }
    }
    if (!completed) {
      const url = req.nextUrl.clone();
      url.pathname = "/onboarding";
      url.search = "";
      // Keep the query (e.g. ?template= from /examples) for after onboarding.
      url.searchParams.set("next", pathname + req.nextUrl.search);
      return NextResponse.redirect(url);
    }
  }

  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};