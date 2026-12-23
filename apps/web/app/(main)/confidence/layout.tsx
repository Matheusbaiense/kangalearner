import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/confidence",
  "Nervous About Driving? Build Your Confidence",
  "Rate how you feel about common driving situations and get a calm tip and a place to practise for each one."
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
