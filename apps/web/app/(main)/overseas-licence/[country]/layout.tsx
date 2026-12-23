import type { Metadata } from "next";
import type { ReactNode } from "react";
import { findCountry } from "@/lib/overseasLicence";
import { pageMetadata } from "@/lib/pageMetadata";

interface Props {
  children: ReactNode;
  params: Promise<{ country: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const country = findCountry((await params).country);
  if (!country) return { title: "Country not found" };

  const name = country.name.en;
  return pageMetadata(
    `/overseas-licence/${country.code}`,
    // O title do layout pai anula o template "%s | KangaLearner" do layout raiz.
    `Driving in Australia with a Licence from ${name} | KangaLearner`,
    `Moving to Australia with a driver licence from ${name}? See whether it is recognised, which tests you may need and how to convert it in your state.`
  );
}

export default function Layout({ children }: Props) {
  return children;
}
