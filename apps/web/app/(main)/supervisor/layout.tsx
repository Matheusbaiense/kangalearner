import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/supervisor",
  "Supervising a Learner Driver: Guide & Checklist",
  "Who can supervise a learner driver, how many logbook hours your state asks for, and a practice checklist to use together."
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
