import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/today",
  "Today's Study Plan",
  "Your streak, how ready you are for the learner test and the best next step for today. Free and no account needed."
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
