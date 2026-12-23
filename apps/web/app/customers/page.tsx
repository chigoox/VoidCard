import Image from "next/image";
import Link from "next/link";
import { showcaseCover } from "@/components/showcase/ShowcaseProfile";
import { AmbientVideo } from "@/components/sections/AmbientVideo";
import { SHOWCASE_TEMPLATES } from "@/lib/editor/showcaseTemplates";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { TrustStrip } from "@/components/trust-strip";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Customers",
  description:
    "Real businesses running on VoidCard. Tap a card, see a profile, watch the wow.",
  path: "/customers",
});

type Customer = {
  handle: string;
  name: string;
  role: string;
  proof: string;
};

// Our own demo profile. Replace with customer-approved stories when collected.
const CUSTOMERS: Customer[] = [
  {
    handle: "voidluxury",
    name: "Void Luxury Detailing",
    role: "Auto detailing studio · Phoenix, AZ",
    proof: "Our own detailing demo page: gallery, booking links and one-tap save-contact.",
  },
];

export default function CustomersPage() {
  return (
    <main className="min-h-screen bg-white text-ink">
      <SiteHeader />

      <section className="mx-auto max-w-4xl px-6 pb-12 pt-20 text-center">
        <p className="text-sm uppercase tracking-[0.2em] text-ink-700">Customers</p>
        <h1 className="mt-3 font-display text-5xl tracking-tight md:text-6xl">
          Real cards, <span className="text-ink">real profiles</span>.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-ink-500">
          No fake testimonials. Until customers approve their stories, here&rsquo;s exactly what a VoidCard page looks like for businesses like yours — every one is clickable and live.
        </p>
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-6 pb-16 md:grid-cols-2 lg:grid-cols-3">
        {CUSTOMERS.map((c) => (
          <Link
            key={c.handle}
            href={`/u/${c.handle}`}
            className="surface flex flex-col p-6 transition hover:ring-1 hover:ring-gold/40"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-ink-700">@{c.handle}</p>
            <h2 className="mt-2 font-display text-2xl">{c.name}</h2>
            <p className="mt-1 text-sm text-ink-400">{c.role}</p>
            <p className="mt-4 flex-1 text-sm text-ink-500">{c.proof}</p>
            <span className="mt-5 text-sm text-ink-700">View live profile →</span>
          </Link>
        ))}
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-ink-700">Example pages</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight md:text-4xl">Built for your trade</h2>
          </div>
          <Link href="/examples" className="text-sm text-ink-700 hover:underline">See all examples →</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {SHOWCASE_TEMPLATES.slice(0, 8).map((template) => {
            const { image, video, accent } = showcaseCover(template);
            return (
              <Link
                key={template.id}
                href={`/examples/${template.id}`}
                className="group relative block aspect-[4/5] overflow-hidden rounded-[22px] bg-onyx-950 text-white"
              >
                {image ? (
                  <Image src={image} alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" className="object-cover transition duration-700 group-hover:scale-[1.04]" />
                ) : null}
                {video ? <AmbientVideo src={video} poster={image} className="absolute inset-0 size-full object-cover" /> : null}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <span className="mb-2 block h-px w-8" style={{ background: accent }} />
                  <p className="font-display text-lg leading-tight sm:text-xl">{template.name}</p>
                  <p className="mt-1 hidden line-clamp-2 text-xs text-white/70 sm:block">{template.description}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-24">
        <div className="surface p-7 text-center">
          <h2 className="font-display text-2xl">Run your business on VoidCard?</h2>
          <p className="mt-2 text-ink-500">
            We&rsquo;re recruiting five customers across detailers, brokers, and creators for filmed
            30-second stories. No actors, no scripts.
          </p>
          <Link href="/contact" className="btn-primary mt-5 inline-flex">Tell us your story</Link>
        </div>
      </section>

      <TrustStrip />
      <SiteFooter />
    </main>
  );
}
