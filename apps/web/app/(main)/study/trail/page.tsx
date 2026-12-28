import type { Metadata } from "next";
import { TrailClient } from "./TrailClient";

export const metadata: Metadata = {
  title: "Learning trail",
  description: "Earn stars topic by topic until you are ready for the test.",
  robots: { index: false }
};

export default function TrailPage() {
  return <TrailClient />;
}
