import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BookingSectionClient } from "@/components/sections/BookingSectionClient";
import { buildCsp } from "@/lib/csp";

vi.mock("server-only", () => ({}));

function bookingFrame() {
  const html = renderToStaticMarkup(
    createElement(BookingSectionClient, {
      ownerSlug: "tony",
      height: 720,
      theme: "onyx",
      ctaLabel: "Book",
      mode: "embed",
      style: {},
    }),
  );
  return {
    sandbox: (html.match(/sandbox="([^"]*)"/)?.[1] ?? "").split(" "),
    src: html.match(/src="([^"]*)"/)?.[1] ?? "",
  };
}

describe("the Boox booking window on a card", () => {
  it("may take the visitor to the payment page after they press the button", () => {
    // Stripe refuses to show its payment page inside a frame, so Boox moves the whole window.
    expect(bookingFrame().sandbox).toContain("allow-top-navigation-by-user-activation");
  });

  it("may not move the visitor's page on its own", () => {
    expect(bookingFrame().sandbox).not.toContain("allow-top-navigation");
  });

  it("comes from an address the card's security policy lets it frame", () => {
    const allowed = buildCsp("n").split("; ").find((d) => d.startsWith("frame-src "))?.split(" ");
    expect(allowed).toContain(new URL(bookingFrame().src).origin);
  });
});
