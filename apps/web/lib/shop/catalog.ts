import type { DbProduct } from "@/lib/cms";

// Shown when the products table is empty or unreachable, so the shop and
// its product pages still work.
export const FALLBACK_PRODUCTS: DbProduct[] = [
  { id: "f-card-pvc",       sku: "card-pvc",       name: "VoidCard PVC",     blurb: "Matte black PVC with gold-foil VoidCard mark. The everyday hand-off.",                          finish: "PVC · Gold foil",          ships: "Ships in 3–5 days",  badge: null,                image_url: null, image_urls: [], price_cents: 1900, currency: "usd", description: null, stripe_price_id: null, active: true, position: 10, metadata: { verified_included: false } },
  { id: "f-card-metal",     sku: "card-metal",     name: "VoidCard Metal",   blurb: "Brushed gold metal with the etched VoidCard emblem. Heavy in the hand.",                       finish: "Metal · Laser etched", ships: "Ships in 5–7 days",  badge: "Includes Verified", image_url: null, image_urls: [], price_cents: 2900, currency: "usd", description: null, stripe_price_id: null, active: true, position: 20, metadata: { verified_included: true } },
  { id: "f-card-custom",    sku: "card-custom",    name: "Custom Art",       blurb: "Your art, your finish. Requires Verified Badge before order.",                                  finish: "Custom · Foil/etch/print", ships: "Ships in 10–14 days",badge: "Verified-only",     image_url: null, image_urls: [], price_cents: 4900, currency: "usd", description: null, stripe_price_id: null, active: true, position: 30, metadata: { verified_included: true, requires_verified: true } },
  { id: "f-keychain",       sku: "keychain",       name: "Keychain",         blurb: "NFC keychain in onyx leather. Same tap-to-share, fits on your keys.",                           finish: "Leather · NFC",            ships: "Ships in 3–5 days",  badge: null,                image_url: null, image_urls: [], price_cents: 1500, currency: "usd", description: null, stripe_price_id: null, active: true, position: 40, metadata: {} },
  { id: "f-stickers-5",     sku: "stickers-5",     name: "Stickers (5)",     blurb: "Pack of five NFC stickers. Stick them on laptops, guitars, lockers.",                           finish: "5× NFC vinyl",             ships: "Ships in 3–5 days",  badge: null,                image_url: null, image_urls: [], price_cents:  900, currency: "usd", description: null, stripe_price_id: null, active: true, position: 50, metadata: {} },
  { id: "f-bundle-starter", sku: "bundle-starter", name: "Starter Bundle",   blurb: "1 metal card + keychain + 5 stickers. Best value for new founders.",                            finish: "Bundle",                   ships: "Ships in 5–7 days",  badge: "Includes Verified", image_url: null, image_urls: [], price_cents: 3500, currency: "usd", description: null, stripe_price_id: null, active: true, position: 60, metadata: { verified_included: true } },
  { id: "f-team-5pack",     sku: "team-5pack",     name: "Team 5-Pack",      blurb: "Five metal cards, brand kit ready. Built for studios and crews.",                               finish: "5× Stainless",             ships: "Ships in 7–10 days", badge: "Includes Verified", image_url: null, image_urls: [], price_cents: 7900, currency: "usd", description: null, stripe_price_id: null, active: true, position: 70, metadata: { verified_included: true } },
  { id: "f-verified-badge", sku: "verified-badge", name: "Verified Badge",   blurb: "One-time upgrade: a verified check on your page, plus custom card art and your own root domain.",                finish: "Digital",                  ships: "Reviewed after checkout",            badge: null,                image_url: null, image_urls: [], price_cents:  500, currency: "usd", description: null, stripe_price_id: null, active: true, position: 90, metadata: { digital: true } },
];

// Product art used until a product has its own photo uploaded.
export const DEFAULT_ART: Record<string, { src: string; fit: "contain" | "cover" }> = {
  "card-pvc": { src: "/marketing/cards/pvc-front.jpg", fit: "contain" },
  "card-metal": { src: "/marketing/cards/metal-front.jpg", fit: "contain" },
  "card-custom": { src: "/marketing/cards/custom.jpg", fit: "cover" },
  "stickers-5": { src: "/marketing/cards/stickers.jpg", fit: "cover" },
  "bundle-starter": { src: "/marketing/cards/mockup.jpg", fit: "cover" },
  "team-5pack": { src: "/marketing/cards/mockup.jpg", fit: "cover" },
  "verified-badge": { src: "/marketing/cards/emblem-sunburst.jpg", fit: "contain" },
};

/** Image list for a product: its own photos, else the default art. */
export function productImages(p: DbProduct): string[] {
  if (p.image_urls.length > 0) return p.image_urls;
  if (p.image_url) return [p.image_url];
  const art = DEFAULT_ART[p.sku];
  return art ? [art.src] : [];
}

/** A fallback product by SKU, used only when the catalog has no products at all. */
export function fallbackProduct(sku: string): DbProduct | null {
  return FALLBACK_PRODUCTS.find((p) => p.sku === sku) ?? null;
}
