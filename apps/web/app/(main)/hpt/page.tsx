import { PrepHubView } from "@/components/journey/PrepHubView";
import { HPT_HUB } from "@/lib/licenceJourney";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/hpt",
  "Hazard Perception Test (HPT) Prep",
  "How the Hazard Perception Test works, what it checks and how to prepare. Free guide in English, Portuguese and Spanish."
);

export default function HptPage() {
  return <PrepHubView hub={HPT_HUB} />;
}
