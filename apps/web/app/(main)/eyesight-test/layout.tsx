import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/eyesight-test",
  "Eyesight Self-Check for Learner Drivers",
  "A rough eyesight check you can do at home before the official licence eyesight test. Free, no account needed."
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
