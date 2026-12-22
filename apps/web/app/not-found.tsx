import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata = { title: "Page not found · VoidCard", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="min-h-screen bg-white text-ink">
      <SiteHeader />
      <section className="mx-auto flex max-w-2xl flex-col items-center px-6 py-24 text-center md:py-32">
        <p className="text-sm uppercase tracking-[0.2em] text-ink-500">404</p>
        <h1 className="mt-3 font-display text-5xl leading-tight tracking-tight md:text-6xl">This page tapped out.</h1>
        <p className="mt-5 max-w-md text-lg text-ink-500">
          The link may be mistyped, or the page was moved. Looking for someone&apos;s page? Their link looks like{" "}
          <span className="whitespace-nowrap text-ink-700">/u/their-name</span>.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary">Go home</Link>
          <Link href="/examples" className="btn-outline">See example pages</Link>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
