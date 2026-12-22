import type { ReactNode } from "react";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Sign in",
  description: "Sign in to edit your VoidCard page, cards and bookings.",
  path: "/login",
});

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
