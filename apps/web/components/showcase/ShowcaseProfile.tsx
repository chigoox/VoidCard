import { Fragment, type CSSProperties } from "react";
import { PublicProfileActions } from "@/components/profile/PublicProfileActions";
import { SectionRenderer } from "@/components/sections/SectionRenderer";
import { ProfileStack } from "@/components/sections/ProfileStack";
import { DesignFx } from "@/components/sections/DesignFx";
import type { ShowcaseTemplate } from "@/lib/editor/showcaseTemplates";
import { applyDesktopPreset, desktopLayoutCss, normalizeDesktopSettings } from "@/lib/sections/desktopLayout";
import { getThemePreset, themeToCss } from "@/lib/themes/presets";
import { Sections } from "@/lib/sections/types";
import { SITE_URL } from "@/lib/seo";

const column: CSSProperties = { width: "100%", maxWidth: "min(100%, var(--vc-max-width, 480px))", background: "transparent", color: "var(--vc-fg, #f7f3ea)" };

/** Renders a designed template the way a published profile shows it. */
export function ShowcaseProfile({ template, handle }: { template: ShowcaseTemplate; handle: string }) {
  const { preset, ...desktop } = template.desktop;
  const settings = normalizeDesktopSettings({ ...desktop, enabled: true });
  const sections = Sections.parse(applyDesktopPreset(template.build(handle), preset, settings.rowHeight));
  // Same Save Contact / Share row a published profile shows under its header.
  // Examples have no stored contact, so Save Contact downloads a sample vCard.
  const headerIndex = sections.findIndex((s) => s.visible !== false && s.type === "header");
  const header = sections[headerIndex];
  const displayName = header?.type === "header" ? header.props.name : template.name;
  const vcard = ["BEGIN:VCARD", "VERSION:3.0", `FN:${displayName}`, `URL:${SITE_URL}/examples/${template.id}`, "NOTE:Example VoidCard page", "END:VCARD"].join("\r\n");
  const actions = (
    <PublicProfileActions
      displayName={displayName}
      profileUrl={`${SITE_URL}/examples/${template.id}`}
      vcardUrl={`data:text/vcard;charset=utf-8,${encodeURIComponent(vcard)}`}
    />
  );

  return (
    <main className="vc-profile-shell home-theme vc-desktop-on min-h-screen">
      <style dangerouslySetInnerHTML={{ __html: themeToCss(getThemePreset(template.themeId), ".vc-profile-shell, .vc-profile") }} />
      <style dangerouslySetInnerHTML={{ __html: desktopLayoutCss(settings) }} />
      <DesignFx />
      <div className="vc-profile mx-auto px-4 pb-32 pt-8 sm:px-6 sm:pt-10" style={column}>
        <ProfileStack
          sections={sections}
          settings={settings}
          renderSection={(s, i) => (
            <Fragment key={s.id}>
              <SectionRenderer section={s} isTop={i === 0} username={handle} showSamples />
              {i === headerIndex ? actions : null}
            </Fragment>
          )}
        />
      </div>
    </main>
  );
}

function luminance(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.5;
  const n = Number.parseInt(m[1]!, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Cover media and a button colour that reads on the dark gallery cards. */
export function showcaseCover(template: ShowcaseTemplate) {
  const built = template.build("example");
  const header = built.find((s) => s.type === "header");
  const themeAccent = getThemePreset(template.themeId).vars["--vc-accent"] ?? "#d4af37";
  // Near-black accents (e.g. ivory-noir) vanish on a dark card; fall back to ivory.
  const accent = luminance(themeAccent) < 0.12 ? "#f5f1e8" : themeAccent;
  const tagline = header?.type === "header" ? header.props.tagline ?? "" : "";
  if (header?.type === "header" && header.props.coverUrl) {
    return { image: header.props.coverUrl, video: header.props.coverVideoUrl, tagline, accent };
  }
  // Pages that open with their own media instead of a header cover.
  for (const section of built) {
    if (section.type === "video" && section.props.poster) return { image: section.props.poster, video: section.props.src, tagline, accent };
    if (section.type === "image") return { image: section.props.src, video: undefined, tagline, accent };
  }
  // Link-in-bio pages without a cover: use the profile photo.
  if (header?.type === "header" && header.props.avatarUrl) {
    return { image: header.props.avatarUrl, video: undefined, tagline, accent };
  }
  return { image: undefined, video: undefined, tagline, accent };
}
