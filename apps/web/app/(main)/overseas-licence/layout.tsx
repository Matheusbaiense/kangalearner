import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata = pageMetadata(
  "/overseas-licence",
  "Driving in Australia with an Overseas Licence",
  "Can you drive on your foreign licence, and how do you convert it? The rules for visitors and new residents in each Australian state, with official links."
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
