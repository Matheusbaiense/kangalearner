import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/quick-quiz",
  "Free 10-Question Road Rules Quiz",
  "Ten real learner test questions from your Australian state. No account needed, instant answers, in English, Portuguese or Spanish."
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
