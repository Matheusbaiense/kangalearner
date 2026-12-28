import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/journey",
  "Learner to Full Licence, Step by Step",
  "Every step from learner permit to full licence in your Australian state: tests, supervised hours, P plates and waiting periods."
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
