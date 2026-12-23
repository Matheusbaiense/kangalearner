import { PrepHubView } from "@/components/journey/PrepHubView";
import { PDA_HUB } from "@/lib/licenceJourney";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/pda",
  "Practical Driving Test (PDA) Prep",
  "What the examiner checks in the practical driving test, common mistakes and how to prepare. Free guide in English, Portuguese and Spanish."
);

export default function PdaPage() {
  return <PrepHubView hub={PDA_HUB} />;
}
