import type { Metadata } from "next";
import { StatsClient } from "./StatsClient";

export const metadata: Metadata = {
  title: "My performance",
  robots: { index: false, follow: false }
};

export default function StudyStatsPage() {
  return <StatsClient />;
}
