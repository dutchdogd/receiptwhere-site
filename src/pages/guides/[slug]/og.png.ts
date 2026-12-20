// /guides/<slug>/og.png: the guide's generated cover (Chat, 2026-12-20): shown on the
// guide and on /guides/, and used as its social card and structured-data image.
// Rendered at build time, self-hosted.
import type { APIRoute, GetStaticPaths } from "astro";
import { getGuides, type Guide } from "../../../lib/guides";
import { coverCardPng } from "../../../lib/og";

export const getStaticPaths = (async () =>
  (await getGuides()).map((guide) => ({ params: { slug: guide.id }, props: { guide } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { data } = (props as { guide: Guide }).guide;
  const png = await coverCardPng({ title: data.title, accent: data.coverCard.accent, motif: data.coverCard.motif, section: "Guides" });
  return new Response(png, { headers: { "Content-Type": "image/png" } });
};
