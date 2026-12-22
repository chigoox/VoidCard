import type { ReactNode } from "react";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Create your free page",
  description: "Claim your handle and build a free VoidCard page — booking, shop, tips and contact in one link.",
  path: "/signup",
});

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
