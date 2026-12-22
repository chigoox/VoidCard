"use client";
import { Suspense, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "../_components/auth-shell";

type Feedback = { kind: "ok" | "err"; text: string };

const ERROR_MESSAGES: Record<string, string> = {
  access_denied: "Google sign-in was cancelled before it could finish.",
  invalid_grant: "That sign-in link expired. Request a fresh one.",
  session: "Your session could not be restored. Sign in again.",
};

function normalizeInternalPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  return value;
}

function buildCallbackPath(nextPath: string | null) {
  const params = new URLSearchParams();
  if (nextPath) params.set("next", nextPath);
  const query = params.toString();
  return query ? `/auth/callback?${query}` : "/auth/callback";
}

function LoginPageFallback() {
  return (
    <AuthShell
      eyebrow="Sign in"
      title="Welcome back"
      description="Sign in with your password, an email link, or Google."
      footer={
        <p className="text-center text-sm text-ivory-mute">
          New here? <Link className="text-gold hover:underline" href="/signup">Create an account</Link>
        </p>
      }
    >
      <div className="h-[32rem] animate-pulse rounded-[2rem] border border-onyx-800 bg-onyx-900/40" />
    </AuthShell>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [msg, setMsg] = useState<Feedback | null>(null);
  const [pending, start] = useTransition();

  const nextPath = normalizeInternalPath(searchParams.get("next"));
  const routeError = searchParams.get("error");

  useEffect(() => {
    const client = createClient();
    void client.auth.getUser().then(({ data: { user } }) => {
      if (user) router.replace(nextPath ?? "/dashboard");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const feedback = msg ?? (routeError ? { kind: "err", text: ERROR_MESSAGES[routeError] ?? routeError.replace(/_/g, " ") } : null);

  function submitMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      try {
        const res = await fetch("/api/auth/magic-link", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, next: nextPath }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) setMsg({ kind: "ok", text: "Check your inbox for the magic link." });
        else if (res.status === 429) setMsg({ kind: "err", text: "Too many tries. Please wait a minute and try again." });
        else setMsg({ kind: "err", text: data?.error ?? "Something went wrong." });
      } catch {
        setMsg({ kind: "err", text: "Couldn't connect. Check your internet and try again." });
      }
    });
  }

  function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password, next: nextPath }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (res.status === 429) {
            setMsg({ kind: "err", text: "Too many tries. Please wait a minute and try again." });
          } else {
            setMsg({ kind: "err", text: data?.error ?? "Something went wrong." });
          }
          return;
        }
        window.location.assign(typeof data?.redirectTo === "string" ? data.redirectTo : buildCallbackPath(nextPath));
      } catch {
        setMsg({ kind: "err", text: "Couldn't connect. Check your internet and try again." });
        return;
      }
    });
  }

  function signInWithGoogle() {
    setMsg(null);
    start(async () => {
      const redirectTo = new URL("/auth/callback", window.location.origin);
      if (nextPath) redirectTo.searchParams.set("next", nextPath);

      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectTo.toString(),
          queryParams: { access_type: "offline", prompt: "select_account" },
        },
      });

      if (error) {
        setMsg({ kind: "err", text: error.message });
      }
    });
  }

  return (
    <AuthShell
      eyebrow="Sign in"
      title="Welcome back"
      description="Sign in with your password, an email link, or Google."
      footer={
        <p className="text-center text-sm text-ivory-mute">
          New here? <Link className="text-gold hover:underline" href={nextPath ? `/signup?next=${encodeURIComponent(nextPath)}` : "/signup"}>Create an account</Link>
        </p>
      }
    >
      <div className="grid grid-cols-2 rounded-pill border border-onyx-700 bg-onyx-900/70 p-1">
        <button
          type="button"
          data-testid="login-mode-password"
          className={`rounded-pill px-4 py-2 text-sm font-medium transition ${mode === "password" ? "" : "text-ivory-mute hover:text-ivory"}`}
          style={mode === "password" ? { background: "#0A0A0A", color: "#FFFFFF" } : undefined}
          onClick={() => {
            setMode("password");
            setMsg(null);
          }}
        >
          Password
        </button>
        <button
          type="button"
          data-testid="login-mode-magic"
          className={`rounded-pill px-4 py-2 text-sm font-medium transition ${mode === "magic" ? "" : "text-ivory-mute hover:text-ivory"}`}
          style={mode === "magic" ? { background: "#0A0A0A", color: "#FFFFFF" } : undefined}
          onClick={() => {
            setMode("magic");
            setMsg(null);
          }}
        >
          Magic link
        </button>
      </div>

      <form onSubmit={mode === "password" ? submitPassword : submitMagicLink} className="mt-6 space-y-4">
        <label className="block">
          <span className="text-xs uppercase tracking-[0.24em] text-ivory-mute">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            data-testid="login-email"
            className="input mt-2 rounded-pill border-onyx-600 bg-onyx-900/70 px-4 py-3"
            placeholder="you@studio.com"
          />
        </label>

        {mode === "password" ? (
          <label className="block">
            <span className="text-xs uppercase tracking-[0.24em] text-ivory-mute">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              data-testid="login-password"
              autoComplete="current-password"
              className="input mt-2 rounded-pill border-onyx-600 bg-onyx-900/70 px-4 py-3"
              placeholder="Enter your password"
            />
          </label>
        ) : (
          <div className="rounded-card border border-onyx-800 bg-onyx-900/45 p-4 text-sm text-ivory-dim">
            We’ll email a one-tap sign-in link to this address. No password required.
          </div>
        )}

        <button
          type="submit"
          disabled={pending}
          data-testid={mode === "password" ? "login-password-submit" : "login-submit"}
          className="btn-gold w-full justify-center"
        >
          {pending ? "Working…" : mode === "password" ? "Sign in with password" : "Send magic link"}
        </button>
      </form>

      <div className="mt-4 rounded-[1.6rem] border border-onyx-800 bg-onyx-900/50 p-4">
        <button
          type="button"
          data-testid="login-google"
          disabled={pending}
          onClick={signInWithGoogle}
          className="btn-ghost w-full justify-center border-onyx-600 bg-onyx-950/60"
        >
          <span className="inline-flex size-6 items-center justify-center rounded-full border border-gold/25 text-xs text-gold">G</span>
          Continue with Google
        </button>
        <p className="mt-3 text-center text-xs leading-5 text-ivory-mute">
          Signed up with Google? Use the same button to sign back in.
        </p>
      </div>

      {feedback && (
        <p data-testid="login-msg" className={`mt-4 text-sm ${feedback.kind === "ok" ? "text-gold" : "text-danger"}`}>
          {feedback.text}
        </p>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-card border border-onyx-800 bg-onyx-900/40 p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-gold/80">Pick up where you left off</p>
          <p className="mt-2 text-sm text-ivory-dim">Didn&apos;t finish setting up? We&apos;ll take you right back to it.</p>
        </div>
        <div className="rounded-card border border-onyx-800 bg-onyx-900/40 p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-gold/80">Your cards stay linked</p>
          <p className="mt-2 text-sm text-ivory-dim">Every card you&apos;ve handed out keeps opening your latest page.</p>
        </div>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginPageContent />
    </Suspense>
  );
}
