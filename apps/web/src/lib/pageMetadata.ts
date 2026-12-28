import type { Metadata } from "next";

const BASE_URL = "https://kangalearner.com.au";

/**
 * Next substitui (não mescla) o `openGraph` do layout quando a página define o seu,
 * então a imagem precisa ser repetida em cada página.
 */
export const OG_IMAGES = [
  {
    url: "/opengraph-image",
    width: 1200,
    height: 630,
    alt: "KangaLearner, Pass Your Australian Learner Test"
  }
];

/** Título, descrição, canonical e Open Graph próprios de uma rota. */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  const url = `${BASE_URL}${path}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", images: OG_IMAGES }
  };
}
