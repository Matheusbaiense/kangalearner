import type { Metadata } from "next";
import { parsePracticeCat } from "@/lib/practiceCat";
import { StudyClient } from "./StudyClient";

export const metadata: Metadata = {
  title: "Study session",
  description:
    "Ten questions at a time, with instant feedback and spaced review of the ones you miss.",
  // Personal, client-only session: nothing here for search engines.
  robots: { index: false }
};

export default async function StudyPage({
  searchParams
}: {
  searchParams: Promise<{ cat?: string; mode?: string }>;
}) {
  const { cat, mode } = await searchParams;
  return <StudyClient cat={parsePracticeCat(cat)} onlyMistakes={mode === "wrong"} />;
}
