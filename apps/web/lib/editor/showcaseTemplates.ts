// Fully designed starting points. Each sets a theme, a desktop layout
// and per-section design, so no two look alike out of the box.

import type { Section as SectionRecord, SectionDesign, Sections, StoreSample } from "@/lib/sections/types";
import type { DesktopLayoutSettings, DesktopPresetId } from "@/lib/sections/desktopLayout";

export type ShowcaseTemplate = {
  id: string;
  name: string;
  description: string;
  themeId: string;
  desktop: Partial<DesktopLayoutSettings> & { preset: DesktopPresetId };
  build: (handle: string) => Sections;
};

const uid = () => crypto.randomUUID();
type Anim = NonNullable<SectionRecord["display"]>["animation"];

function motion(animation: Anim, delay = 0, trigger: "load" | "view" = "view"): SectionRecord["display"] {
  return { animation, animationTrigger: trigger, animationDelay: delay };
}

function header(props: { name: string; handle: string; tagline: string; descriptors?: string[]; avatarUrl?: string; avatarShape?: "circle" | "rounded" | "square"; avatarRing?: "accent" | "gradient" | "none"; layout?: "center" | "left" | "hero"; coverUrl?: string; coverVideoUrl?: string; coverFullBleed?: boolean }, design: SectionDesign, display?: SectionRecord["display"]): SectionRecord {
  const { coverFullBleed = false, ...rest } = props;
  return { id: uid(), type: "header", visible: true, design, display, props: { ...rest, showSaveContact: true, showVerified: true, coverFullBleed, coverShadow: false } };
}
function stats(items: Array<[string, string]>, design: SectionDesign, title?: string, display?: SectionRecord["display"], countUp = true): SectionRecord {
  return { id: uid(), type: "stats", visible: true, design, display, props: { title, countUp, items: items.map(([value, label]) => ({ value, label })) } };
}
function feature(icon: string, title: string, body: string, design: SectionDesign, display?: SectionRecord["display"], cta?: [string, string]): SectionRecord {
  return { id: uid(), type: "feature", visible: true, design, display, props: { icon, title, body, ...(cta ? { ctaLabel: cta[0], ctaUrl: cta[1] } : {}) } };
}
function quote(text: string, author: string, role: string, design: SectionDesign, display?: SectionRecord["display"], rating = 5, avatarUrl?: string): SectionRecord {
  return { id: uid(), type: "testimonial", visible: true, design, display, props: { quote: text, author, role, rating, ...(avatarUrl ? { avatarUrl } : {}) } };
}
function link(label: string, url: string, style: "pill" | "card" | "ghost" | "gold" | "glass" | "outline" | "underline" | "neon", display?: SectionRecord["display"], design?: SectionDesign): SectionRecord {
  return { id: uid(), type: "link", visible: true, display, design, props: { label, url, style } };
}
function text(md: string, design: SectionDesign, display?: SectionRecord["display"]): SectionRecord {
  return { id: uid(), type: "markdown", visible: true, design, display, props: { md } };
}
function social(handle: string, platforms: Array<"instagram" | "tiktok" | "x" | "linkedin" | "youtube">, design?: SectionDesign): SectionRecord {
  return { id: uid(), type: "social", visible: true, design, props: { displayMode: "iconLabel", items: platforms.map((platform) => ({ platform, handle })) } };
}
function image(src: string, alt: string, design?: SectionDesign, display?: SectionRecord["display"], fullWidth = false): SectionRecord {
  return { id: uid(), type: "image", visible: true, design, display, props: { src, alt, rounded: !fullWidth, fullWidth } };
}
function ambientVideo(src: string, poster: string, aspect: "16/9" | "21/9" | "4/5" | "1/1", caption?: string, display?: SectionRecord["display"]): SectionRecord {
  return { id: uid(), type: "video", visible: true, display, props: { src, poster, ambient: true, aspect, caption } };
}

// First-party media shipped in /public (see scripts/showcase-media).
const M = {
  gold: "/showcase/gold-dust.mp4",
  goldStill: "/showcase/gold-dust.jpg",
  aurora: "/showcase/aurora-silk.mp4",
  auroraStill: "/showcase/aurora-silk.jpg",
  auroraStill2: "/showcase/aurora-silk-2.jpg",
  auroraStill3: "/showcase/aurora-silk-3.jpg",
  light: "/showcase/light-shadow.mp4",
  lightStill: "/showcase/light-shadow.jpg",
  neon: "/showcase/neon-grid.mp4",
  neonStill: "/showcase/neon-grid.jpg",
  neonStill2: "/showcase/neon-grid-2.jpg",
  botanical: "/showcase/botanical-light.mp4",
  botanicalStill: "/showcase/botanical-light.jpg",
};


// Photography for the designed templates (generated for these pages; see
// public/showcase/photos). Swap a path here to re-shoot a template.
const PHOTO = (name: string) => `/showcase/photos/${name}.jpg`;
const P = {
  stylistHero: PHOTO("stylist-hero"),
  stylistAtelier: PHOTO("stylist-atelier"),
  creatorAvatar: PHOTO("creator-avatar"),
  fashionHero: PHOTO("fashion-hero"),
  fashionLook1: PHOTO("fashion-look-1"),
  fashionLook2: PHOTO("fashion-look-2"),
  fashionLook3: PHOTO("fashion-look-3"),
  hairHero: PHOTO("hair-hero"),
  hairWork1: PHOTO("hair-blonde"),
  hairWork2: PHOTO("hair-silk-press"),
  hairWork3: PHOTO("hair-waves"),
  musicHero: PHOTO("music-hero"),
  musicStage: PHOTO("music-stage"),
  nailsHero: PHOTO("nails-hero"),
  nailsSet1: PHOTO("nails-chrome"),
  nailsSet2: PHOTO("nails-lilac"),
  nailsSet3: PHOTO("nails-cat-eye"),
};
// Product shots for the sample shops.
const S = {
  cashmere: PHOTO("shop-stylist-cashmere"),
  overcoat: PHOTO("shop-fashion-overcoat"),
  silkSet: PHOTO("shop-fashion-silk"),
  serum: PHOTO("shop-hair-serum"),
  hairMask: PHOTO("shop-hair-mask"),
  pressOns: PHOTO("shop-nails-press-on"),
  cuticleOil: PHOTO("shop-nails-oil"),
  roseVinyl: PHOTO("shop-music-vinyl"),
  tourTee: PHOTO("shop-music-tee"),
  neonVinyl: PHOTO("shop-dj-vinyl"),
  hoodie: PHOTO("shop-dj-hoodie"),
  tea: PHOTO("shop-wellness-tea"),
  monograph: PHOTO("shop-arch-monograph"),
  print: PHOTO("shop-arch-print"),
};

function gallery(photos: Array<[string, string]>, design: SectionDesign, display?: SectionRecord["display"], layout: "grid" | "masonry" | "carousel" = "grid"): SectionRecord {
  return { id: uid(), type: "gallery", visible: true, design, display, props: { images: photos.map(([src, alt]) => ({ src, alt })), layout, lightbox: true, carouselFullWidth: false, filters: [], showCategoryStories: false } };
}
type BookingSamples = NonNullable<Extract<SectionRecord, { type: "booking" }>["props"]["samples"]>;
function booking(handle: string, ctaLabel: string, display?: SectionRecord["display"], design?: SectionDesign, samples?: BookingSamples, heading?: string): SectionRecord {
  // With samples: the native widget (pick service → time → details) runs on
  // example data so the showcase demonstrates in-page booking. Without: a
  // single button that opens Boox, which works before an account is linked.
  return {
    id: uid(), type: "booking", visible: true, display, design,
    props: { provider: "boox", ownerSlug: handle, mode: samples ? "native" : "button", theme: "onyx", height: 820, ctaLabel, heading, samples },
  };
}
const svc = (name: string, dollars: number, durationMinutes: number, description?: string) => ({ name, priceCents: dollars * 100, durationMinutes, description });

function email(label: string, address: string, design?: SectionDesign): SectionRecord {
  return { id: uid(), type: "email", visible: true, design, props: { label, email: address } };
}

function tipJar(amounts: number[], display?: SectionRecord["display"], design?: SectionDesign): SectionRecord {
  // Shows the tip buttons before Stripe is connected; checkout opens once it is.
  return { id: uid(), type: "tip", visible: true, display, design, props: { stripeAccountId: "", amounts } };
}
function signup(title: string, design?: SectionDesign, display?: SectionRecord["display"]): SectionRecord {
  return { id: uid(), type: "form", visible: true, design, display, props: { title, fields: [{ name: "email", label: "Email", required: true, type: "email" }], successMessage: "You're in — see you Sunday.", proLeadMode: false, requireConsent: false, requireCaptcha: false } };
}
function qr(url: string, label: string, display?: SectionRecord["display"]): SectionRecord {
  return { id: uid(), type: "qr", visible: true, display, props: { url, label } };
}

type Sample = StoreSample;
/** A shop pre-filled with sample products; they show in previews until real products are picked. */
function store(title: string, samples: Sample[], opts: { layout?: "grid" | "list"; buttonLabel?: string; design?: SectionDesign; display?: SectionRecord["display"] } = {}): SectionRecord {
  return {
    id: uid(),
    type: "store",
    visible: true,
    design: opts.design,
    display: opts.display,
    props: { title, productIds: [], layout: opts.layout ?? "grid", showPrice: true, buttonLabel: opts.buttonLabel ?? "Buy now", samples },
  };
}
const usd = (dollars: number) => Math.round(dollars * 100);
const SIZES = ["XS", "S", "M", "L", "XL"];

export const SHOWCASE_TEMPLATES: ShowcaseTemplate[] = [
  {
    id: "maison-noir",
    name: "Maison Noir",
    description: "Luxury stylist · gold foil, pinned sidebar, a curated shop of signature pieces.",
    themeId: "onyx-gold",
    desktop: { preset: "sidebar", maxWidth: 1240, gap: 22, rowHeight: 40, tiles: "none" },
    build: (handle) => [
      header(
        { name: "Maison Noir", handle, tagline: "Private wardrobe styling for people who dress with intent.", descriptors: ["Paris", "London", "By appointment"], layout: "hero", coverUrl: P.stylistHero },
        { radius: 30, shadow: "lift" },
        motion("blur-in", 0, "load"),
      ),
      stats([["14", "Years dressing clients"], ["1,200+", "Looks composed"], ["98%", "Clients who return"]], { surface: "foil", ambient: "border-flow", shadow: "glow", radius: 26, padding: 34, align: "start", speed: "slow", media: { video: M.gold, image: M.goldStill, overlay: 25, minHeight: 200 } }, "The atelier", motion("rise", 80)),
      store("The Edit", [
        { name: "Camel cashmere wrap", description: "Woven in Scotland, finished by hand. The one piece every client asks us to find again.", priceCents: usd(420), currency: "usd", image: S.cashmere, kind: "physical" },
        { name: "The Capsule Guide", description: "Our 40-page method for a 30-piece wardrobe — with shopping lists for every season. Instant download.", priceCents: usd(65), currency: "usd", image: P.stylistAtelier, kind: "digital" },
        { name: "Styling session gift card", description: "Ninety minutes with a Maison Noir stylist, delivered to their inbox with your note.", priceCents: usd(350), currency: "usd", image: P.stylistHero, kind: "digital" },
      ], { layout: "list", buttonLabel: "Add to order", display: motion("rise", 120) }),
      feature("calendar", "Private consultation", "Ninety minutes in your wardrobe or ours. We edit first, then build — one inevitable piece at a time.", { surface: "card", shadow: "lift", hover: "lift", radius: 26, padding: 30, align: "start" }, motion("rise", 140), ["Reserve a date", "https://example.com/book"]),
      quote("She saw the version of me I kept putting off. Every piece still feels inevitable.", "Camille R.", "Gallery director, Paris", { surface: "outline", font: "display", scale: "lg", radius: 26, padding: 34, align: "start" }, motion("reveal", 120)),
      link("Book a consultation", "https://example.com/book", "gold", motion("rise", 240)),
      social(handle, ["instagram", "tiktok"]),
    ],
  },
  {
    id: "jade-monroe",
    name: "Jade Monroe",
    description: "Creator link-in-bio · link stack, booking, tip jar, newsletter, QR.",
    themeId: "peach-fuzz",
    desktop: { preset: "wide", maxWidth: 760, gap: 16, rowHeight: 36, tiles: "none" },
    build: (handle) => [
      header(
        { name: "Jade Monroe", handle, tagline: "Podcast host & brand storyteller. New episodes every Sunday.", descriptors: ["Creator", "Podcast", "Speaker"], layout: "center", avatarUrl: P.creatorAvatar, avatarShape: "circle", avatarRing: "gradient" },
        {},
        motion("rise", 0, "load"),
      ),
      link("New episode: Soft Life, Hard Numbers", "https://open.spotify.com", "gold", motion("rise", 60)),
      link("Watch the podcast on YouTube", "https://youtube.com", "card", motion("rise", 100)),
      link("Shop my favorites", "https://example.com/favorites", "card", motion("rise", 140)),
      link("Work with me — media kit", "https://example.com/media-kit", "card", motion("rise", 180)),
      booking(handle, "Book me for your event", motion("rise", 220), { radius: 48 }, {
        depositCents: 5000,
        services: [svc("Podcast guest spot", 250, 60, "Remote or in studio"), svc("Keynote talk", 1500, 90, "Creator economy & audience"), svc("Brand strategy call", 150, 45)],
      }, "Book Jade"),
      signup("Get the Sunday letter", { surface: "card", shadow: "soft", radius: 24, padding: 22 }, motion("rise", 260)),
      tipJar([300, 500, 1000], motion("rise", 300)),
      social(handle, ["instagram", "tiktok", "youtube", "x"]),
      qr("https://vcard.ed5enterprise.com/examples/jade-monroe", "Scan to open my page", motion("rise", 340)),
    ],
  },
  {
    id: "row-atelier",
    name: "Row Atelier",
    description: "Clothing boutique · shop-first storefront with sizes, lookbook carousel, sand tones.",
    themeId: "sand-dune",
    desktop: { preset: "wide", maxWidth: 1180, gap: 22, rowHeight: 40, tiles: "none" },
    build: (handle) => [
      header(
        { name: "Row Atelier", handle, tagline: "Small-batch tailoring and everyday luxury, cut in our studio downtown.", descriptors: ["Womenswear", "Menswear", "Made in LA"], layout: "left", coverUrl: P.fashionHero, coverFullBleed: true },
        { letterSpacing: -1 },
        motion("reveal", 0, "load"),
      ),
      text("**The Autumn Drop is live.** Wool overcoats, silk shirting and the trouser everyone asks about — three pieces per size, then they're gone.", { surface: "outline", align: "start", radius: 6, padding: 22, font: "display" }, motion("rise", 60)),
      store("Shop the drop", [
        { name: "The Column Coat", description: "Double-faced Italian wool, hand-finished seams, cut long and straight.", priceCents: usd(640), currency: "usd", image: S.overcoat, images: [P.fashionLook1], kind: "physical", variants: SIZES },
        { name: "Silk shirt & pleat trouser", description: "Sand-washed silk with a pleated wool trouser — sold as a set.", priceCents: usd(385), currency: "usd", image: S.silkSet, images: [P.fashionLook3], kind: "physical", variants: SIZES },
        { name: "Evening tailoring", description: "A softly structured jacket in midnight wool with a satin lapel.", priceCents: usd(520), currency: "usd", image: P.fashionLook2, kind: "physical", variants: ["36", "38", "40", "42", "44"] },
        { name: "The studio suit", description: "Relaxed two-piece in undyed linen. Last one in this run.", priceCents: usd(460), currency: "usd", image: P.fashionLook3, kind: "physical", variants: ["S", "M"], soldOut: true },
      ], { layout: "grid", buttonLabel: "Add to bag", display: motion("rise", 100) }),
      gallery([[P.fashionLook1, "Look 01 — the column coat"], [P.fashionLook2, "Look 02 — evening tailoring"], [P.fashionLook3, "Look 03 — the studio suit"]], { radius: 6, padding: 0 }, motion("reveal", 120), "carousel"),
      stats([["3", "Pieces per size, max"], ["100%", "Natural fibres"], ["Free", "Alterations for life"]], { surface: "outline", font: "display", align: "start", radius: 6, padding: 28 }, undefined, motion("rise", 160), false),
      link("Book a fitting", "https://example.com/fitting", "outline", motion("rise", 240)),
      link("Visit the studio", "https://maps.google.com", "underline", motion("rise", 280)),
      social(handle, ["instagram", "tiktok"]),
    ],
  },
  {
    id: "solene",
    name: "Solène",
    description: "Music artist · avatar profile, stage film, merch table, tour dates.",
    themeId: "rose-dusk",
    desktop: { preset: "magazine", maxWidth: 1200, gap: 20, rowHeight: 34, tiles: "none" },
    build: (handle) => [
      header(
        { name: "SOLÈNE", handle, tagline: "Midnight soul, velvet synths. New single “Glasshouse” out now.", descriptors: ["Singer", "Songwriter", "Paris → LA"], layout: "center", coverUrl: P.musicStage, avatarUrl: P.musicHero, avatarShape: "circle", avatarRing: "gradient" },
        { uppercase: true, letterSpacing: 6, accent: "#fda4af" },
        motion("scale-in", 0, "load"),
      ),
      link("Listen to “Glasshouse”", "https://open.spotify.com", "neon", motion("rise", 60), { accent: "#fda4af" }),
      link("Apple Music", "https://music.apple.com", "glass", motion("rise", 100)),
      store("Merch table", [
        { name: "Glasshouse — rose vinyl", description: "Limited 12\" pressing on translucent rose vinyl, with a signed insert.", priceCents: usd(38), currency: "usd", image: S.roseVinyl, kind: "physical" },
        { name: "Glasshouse Tour tee", description: "Heavyweight washed-black cotton with the tour artwork on the back.", priceCents: usd(42), currency: "usd", image: S.tourTee, kind: "physical", variants: ["S", "M", "L", "XL"] },
        { name: "Hi-res album download", description: "24-bit WAV + lyric booklet, delivered instantly.", priceCents: usd(15), currency: "usd", image: P.musicHero, kind: "digital" },
      ], { layout: "grid", buttonLabel: "Get it", display: motion("rise", 140) }),
      text("## The Glasshouse Tour\n**Oct 18** — Los Angeles, The Wiltern\n\n**Oct 24** — New York, Brooklyn Steel\n\n**Nov 02** — London, KOKO\n\n**Nov 09** — Paris, La Cigale", { surface: "card", shadow: "lift", align: "start", radius: 24, padding: 30, font: "display" }, motion("rise", 160)),
      link("Tour tickets", "https://example.com/tour", "gold", motion("rise", 200)),
      social(handle, ["instagram", "tiktok", "youtube"]),
    ],
  },
  {
    id: "gloss-hair",
    name: "Gloss Hair Studio",
    description: "Hair salon · one-tap booking, service menu, portfolio, aftercare shop.",
    themeId: "champagne-glam",
    desktop: { preset: "sidebar", maxWidth: 1200, gap: 22, rowHeight: 40, tiles: "none" },
    build: (handle) => [
      header(
        { name: "Gloss Hair Studio", handle, tagline: "Colour, cuts and silk-press finishes that move like they're lit from within.", descriptors: ["Colour", "Silk press", "Extensions"], layout: "hero", coverUrl: P.hairHero },
        { radius: 30, shadow: "lift" },
        motion("blur-in", 0, "load"),
      ),
      booking(handle, "Book your chair", motion("rise", 60), { shadow: "glow", radius: 48 }, {
        depositCents: 2500,
        services: [svc("Silk press", 85, 90, "Wash, blow-out & press"), svc("Balayage", 220, 180, "Includes toner & gloss"), svc("Signature waves", 95, 75), svc("Trim & treatment", 60, 45)],
      }, "Book your chair"),
      gallery([[P.hairWork1, "Platinum silk press"], [P.hairWork2, "Sleek glass-hair finish"], [P.hairWork3, "Soft evening waves"]], { radius: 26 }, motion("reveal", 100), "masonry"),
      text("## Service menu\n**Signature silk press** — from $95\n\n**Lived-in blonde** — from $240\n\n**Precision cut & finish** — from $80\n\n**Hand-tied extensions** — consult", { surface: "glass", shadow: "soft", align: "start", radius: 26, padding: 30 }, motion("rise", 140)),
      store("Aftercare", [
        { name: "Gloss Drops serum", description: "The finishing oil we use on every silk press. Weightless shine, zero frizz for a week.", priceCents: usd(38), currency: "usd", image: S.serum, kind: "physical" },
        { name: "Bond repair mask", description: "Ten-minute weekly treatment for colour-treated hair.", priceCents: usd(46), currency: "usd", image: S.hairMask, kind: "physical" },
      ], { layout: "list", buttonLabel: "Add to bag", display: motion("rise", 180) }),
      quote("My colour has never looked this expensive. I get asked who does my hair every single week.", "Tasha M.", "Client since 2021", { surface: "card", shadow: "lift", font: "display", radius: 26, padding: 30 }, motion("rise", 200), 5, P.hairWork2),
      social(handle, ["instagram", "tiktok"]),
    ],
  },
  {
    id: "lacquer-lounge",
    name: "Lacquer Lounge",
    description: "Nail studio · press-on shop, set gallery, price menu, Boox booking.",
    themeId: "blush-studio",
    desktop: { preset: "bento", maxWidth: 1200, gap: 18, rowHeight: 36, tiles: "none" },
    build: (handle) => [
      header(
        { name: "Lacquer Lounge", handle, tagline: "Structured gel, chrome and hand-painted art — sets that last three weeks and look like day one.", descriptors: ["Gel-X", "Chrome", "Press-ons"], layout: "center", coverUrl: P.nailsHero, avatarUrl: P.nailsSet1, avatarShape: "rounded", avatarRing: "accent" },
        { accent: "#f9a8d4" },
        motion("rise", 0, "load"),
      ),
      booking(handle, "Book your set", motion("scale-in", 60), { shadow: "glow", radius: 48, accent: "#ec4899" }, {
        depositCents: 2000,
        services: [svc("Gel-X full set", 75, 90, "Any length, solid color"), svc("Chrome & cat-eye", 90, 105), svc("Structured manicure", 55, 60), svc("Fill (2–3 weeks)", 50, 60)],
      }, "Book your set"),
      store("Salon sets, at home", [
        { name: "Pink chrome press-ons", description: "Our best-selling almond set, hand-finished in the studio. 24 nails in 12 sizes, glue and file included.", priceCents: usd(48), currency: "usd", image: S.pressOns, images: [P.nailsSet1], kind: "physical", variants: ["Short almond", "Medium almond", "Long almond"] },
        { name: "Rose cuticle oil duo", description: "Pen for your bag, bottle for your nightstand.", priceCents: usd(24), currency: "usd", image: S.cuticleOil, kind: "physical" },
        { name: "Lilac aura press-ons", description: "Soft lilac French with a pearl aura.", priceCents: usd(44), currency: "usd", image: P.nailsSet2, kind: "physical", variants: ["Short squoval", "Medium squoval"] },
      ], { layout: "grid", buttonLabel: "Add to bag", display: motion("rise", 100) }),
      gallery([[P.nailsSet1, "Pink chrome almond set"], [P.nailsSet2, "Lilac aura French"], [P.nailsSet3, "Velvet cat-eye"]], { radius: 28 }, motion("reveal", 120), "carousel"),
      text("## Menu\n**Gel-X full set** — $75\n\n**Structured gel manicure** — $55\n\n**Chrome or cat-eye** — +$15\n\n**Hand-painted art** — from $10 a nail", { surface: "gradient", bg: "#fce7f3", bg2: "#fbcfe8", gradientAngle: 150, text: "#500724", accent: "#be185d", align: "start", radius: 28, padding: 30 }, motion("rise", 140)),
      quote("Three weeks in and not a single chip. I've stopped going anywhere else.", "Alexis R.", "Regular since 2023", { surface: "card", shadow: "soft", hover: "lift", radius: 28, padding: 30 }, motion("rise", 200), 5, P.nailsSet3),
      social(handle, ["instagram", "tiktok"]),
    ],
  },
  {
    id: "nova-nights",
    name: "Nova Nights",
    description: "DJ & artist · neon video, vinyl and merch drop, sample packs, mono type.",
    themeId: "tokyo-nights",
    desktop: { preset: "bento", maxWidth: 1240, gap: 16, rowHeight: 32, tiles: "none" },
    build: (handle) => [
      ambientVideo(M.neon, M.neonStill, "21/9", undefined, motion("fade", 0, "load")),
      header(
        { name: "DJ NOVA", handle, tagline: "Deep house & late-night techno · Tokyo → Berlin", descriptors: ["Resident @ Void", "Afterglow EP out now"], layout: "left" },
        { font: "mono", uppercase: true, letterSpacing: 4, accent: "#f472b6" },
        motion("slide-up", 80, "load"),
      ),
      feature("calendar", "Berlin · Oct 12", "Headline set at Void, 02:00 till close. Last 200 tickets.", { hover: "glow", accent: "#22d3ee", font: "mono", radius: 20, padding: 26, media: { image: M.neonStill2, overlay: 55, minHeight: 220 } }, motion("flip-in", 120), ["Get tickets", "https://example.com/tickets"]),
      store("Afterglow drop", [
        { name: "Afterglow EP — 12\" vinyl", description: "Four tracks, black vinyl, neon-foil sleeve. Numbered run of 500.", priceCents: usd(32), currency: "usd", image: S.neonVinyl, kind: "physical" },
        { name: "Void Resident hoodie", description: "450gsm heavyweight fleece, tonal embroidery.", priceCents: usd(85), currency: "usd", image: S.hoodie, kind: "physical", variants: ["S", "M", "L", "XL"] },
        { name: "Night Shift sample pack", description: "320 drums, loops and one-shots from the EP sessions. WAV, royalty-free.", priceCents: usd(29), currency: "usd", image: M.neonStill2, kind: "digital" },
        { name: "Live set stems", description: "The full Void set, split into 8 stems for remixing.", priceCents: usd(19), currency: "usd", image: M.neonStill, kind: "digital" },
      ], { layout: "grid", buttonLabel: "Cop it", display: motion("rise", 160) }),
      stats([["48M", "Streams"], ["120", "Shows a year"], ["3", "Continents"]], { surface: "glass", shadow: "glow", accent: "#f472b6", font: "mono", radius: 20, padding: 26 }, undefined, motion("rise", 200)),
      link("Listen on Spotify", "https://open.spotify.com", "neon", motion("rise", 240), { accent: "#22d3ee" }),
      link("Booking & press", "https://example.com/booking", "outline", motion("rise", 300), { accent: "#a78bfa" }),
      social(handle, ["instagram", "tiktok", "youtube"], { font: "mono" }),
    ],
  },
  {
    id: "verdant",
    name: "Verdant",
    description: "Wellness coach · digital programs shop, calm greens, one wide column.",
    themeId: "matcha",
    desktop: { preset: "wide", maxWidth: 980, gap: 24, rowHeight: 40, tiles: "none" },
    build: (handle) => [
      header(
        { name: "Maya Linden", handle, tagline: "Breath, strength and nourishment — coaching for a calmer, stronger you.", descriptors: ["Coach", "Breathwork", "Nutrition"], layout: "hero", coverUrl: M.botanicalStill, coverVideoUrl: M.botanical },
        { radius: 34, shadow: "soft", accent: "#d9f99d" },
        motion("rise", 0, "load"),
      ),
      text("Start where you are. Everything below can be done from home, at your pace — and every program comes with a free check-in call.", { font: "display", scale: "lg", align: "center", padding: 18 }, motion("rise", 80)),
      store("Programs & rituals", [
        { name: "Reset — 12-week program", description: "Video lessons, a printable planner and weekly breathwork audio. Lifetime access.", priceCents: usd(149), currency: "usd", image: M.botanicalStill, kind: "digital" },
        { name: "Sunday Breath — audio series", description: "Eight guided sessions, 10 to 25 minutes each.", priceCents: usd(29), currency: "usd", image: M.lightStill, kind: "digital" },
        { name: "Evening calm tea", description: "Chamomile, lemon balm and lavender, blended in small batches. 40 cups per tin.", priceCents: usd(22), currency: "usd", image: S.tea, kind: "physical" },
      ], { layout: "list", buttonLabel: "Begin", display: motion("rise", 120) }),
      stats([["500+", "Clients guided"], ["4.9★", "Average rating"], ["10", "Years practicing"]], { surface: "gradient", bg: "#e7f0da", bg2: "#cfe3c0", gradientAngle: 160, text: "#1f3316", accent: "#3f6b2a", radius: 28, padding: 28 }, undefined, motion("rise", 220)),
      quote("I came for better sleep and left with a whole new relationship with my body.", "Priya S.", "Client since 2023", { surface: "glass", shadow: "soft", radius: 28, padding: 30 }, motion("rise", 260)),
      link("Book a free discovery call", "https://example.com/call", "gold", motion("rise", 300)),
      social(handle, ["instagram", "youtube"]),
    ],
  },
  {
    id: "ivory-stone",
    name: "Ivory & Stone",
    description: "Architecture studio · editorial serif, magazine layout, monograph & print shop.",
    themeId: "ivory-noir",
    desktop: { preset: "magazine", maxWidth: 1180, gap: 28, rowHeight: 40, tiles: "none" },
    build: (handle) => [
      image(M.lightStill, "Afternoon light crossing a plaster wall in an Ivory & Stone residence", undefined, motion("fade", 0, "load"), true),
      header(
        { name: "Ivory & Stone", handle, tagline: "Architecture and interiors, drawn by hand, built to last a century.", descriptors: ["Residential", "Hospitality", "Est. 1998"], layout: "left" },
        { font: "display", letterSpacing: -2 },
        motion("reveal", 80, "load"),
      ),
      text("## Practice\nWe design quiet buildings for loud cities — rooms that hold light, age gracefully and ask nothing of the people inside them.", { surface: "outline", font: "display", align: "start", radius: 2, padding: 34, borderWidth: 1 }, motion("reveal", 120)),
      feature("map-pin", "Residences", "Private homes from Lisbon to Kyoto, each drawn around a single view.", { surface: "outline", hover: "lift", align: "start", radius: 2, padding: 30 }, motion("reveal", 180), ["Selected homes", "https://example.com/homes"]),
      feature("briefcase", "Hospitality", "Hotels and restaurants designed to be remembered, not photographed.", { surface: "outline", hover: "lift", align: "start", radius: 2, padding: 30 }, motion("reveal", 240), ["Selected work", "https://example.com/hospitality"]),
      store("Studio editions", [
        { name: "Twenty-Six Years — monograph", description: "320 pages of drawings, models and finished rooms. Clothbound, signed by the partners.", priceCents: usd(120), currency: "usd", image: S.monograph, kind: "physical" },
        { name: "Stair, Lisbon — archival print", description: "Silver gelatin print, 50 × 70 cm, framed in oak. Edition of 25.", priceCents: usd(680), currency: "usd", image: S.print, kind: "physical" },
      ], { layout: "list", buttonLabel: "Order", display: motion("reveal", 200) }),
      quote("They listened for a year before drawing a single line. The house feels like it was always there.", "Henrik & Sofia L.", "Clients, Copenhagen", { font: "display", scale: "lg", align: "start", padding: 12 }, motion("reveal", 160)),
      link("Studio journal", "https://example.com/journal", "underline"),
      email("Write to the studio", "studio@example.com", { surface: "outline", radius: 2, padding: 6 }),
    ],
  },
  {
    id: "aurora-studio",
    name: "Aurora Studio",
    description: "Creative agency · aurora gradients, bento, 3D tilt, digital asset shop.",
    themeId: "obsidian-amethyst",
    desktop: { preset: "bento", maxWidth: 1280, gap: 18, rowHeight: 36, tiles: "none" },
    build: (handle) => [
      header(
        { name: "Aurora Studio", handle, tagline: "Brand worlds for companies that refuse to look ordinary.", descriptors: ["Identity", "Motion", "Digital"], layout: "hero", coverUrl: M.auroraStill, coverVideoUrl: M.aurora },
        { radius: 34, shadow: "lift", accent: "#f0abfc" },
        motion("blur-in", 0, "load"),
      ),
      stats([["86", "Brands launched"], ["12", "Design awards"], ["4 wks", "Average sprint"]], { surface: "spotlight", hover: "tilt", shadow: "lift", radius: 28, padding: 30, accent: "#c084fc" }, undefined, motion("scale-in", 60)),
      feature("star", "Identity", "Names, marks and systems with a point of view.", { hover: "tilt", shadow: "lift", radius: 28, padding: 28, accent: "#f0abfc", media: { image: M.auroraStill2, overlay: 45, minHeight: 240 } }, motion("tilt-in", 100)),
      feature("video", "Motion", "Logos that breathe. Launch films that stop thumbs.", { surface: "glass", hover: "tilt", shadow: "lift", radius: 28, padding: 28, accent: "#a5b4fc" }, motion("tilt-in", 180)),
      store("Studio toolkit", [
        { name: "Brand starter kit", description: "Logo grid, type pairings and 40 social templates — the system we start every client on.", priceCents: usd(180), currency: "usd", image: M.auroraStill2, kind: "digital" },
        { name: "Aurora LUT pack", description: "12 colour grades for Premiere, Resolve and Final Cut.", priceCents: usd(45), currency: "usd", image: M.auroraStill3, kind: "digital" },
        { name: "Pitch deck template", description: "The 18-slide deck structure behind our last 30 wins. Keynote + Figma.", priceCents: usd(90), currency: "usd", image: M.auroraStill, kind: "digital" },
      ], { layout: "grid", buttonLabel: "Download", display: motion("rise", 140) }),
      quote("Aurora didn't redesign our brand — they gave it a pulse. Sign-ups doubled in a month.", "Maya Chen", "Founder, Lumen", { surface: "card", shadow: "lift", radius: 28, padding: 32, bg: "#12051f", border: "#7c3aed", borderWidth: 1, accent: "#f0abfc" }, motion("rise", 120)),
      link("Start a project", "https://example.com/start", "neon", motion("rise", 200), { accent: "#e879f9" }),
      link("See case studies", "https://example.com/work", "glass", motion("rise", 260)),
    ],
  },
];
