import type { Metadata } from "next";
import { OG_IMAGES } from "@/lib/pageMetadata";
import { MockTestClient } from "./MockTestClient";

export const metadata: Metadata = {
  title: "Free Australian Learner Mock Test",
  description:
    "Take a free learner licence mock test in your state's official format, with real " +
    "questions from all 8 Australian states and territories. In English, Portuguese and Spanish.",
  alternates: { canonical: "https://kangalearner.com.au/mock-test" },
  openGraph: {
    title: "Free Australian Learner Mock Test",
    description: "Real questions and the official pass mark for your state. Practice or exam mode.",
    url: "https://kangalearner.com.au/mock-test",
    images: OG_IMAGES
  }
};

export default function MockTestPage() {
  return <MockTestClient />;
}
