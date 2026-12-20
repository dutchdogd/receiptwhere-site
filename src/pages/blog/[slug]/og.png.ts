// /blog/<slug>/og.png: the generated cover (Chat, 2026-12-20) of a post without a cover
// image: shown on the post and in blog lists, and used as its social card (og:image)
// and structured-data image. Rendered at build time, self-hosted. Posts with a cover
// image use crops of that image instead, so they get no og.png.
import type { APIRoute, GetStaticPaths } from "astro";
import { getPosts, type Post } from "../../../lib/blog";
import { coverCardPng } from "../../../lib/og";

export const getStaticPaths = (async () =>
  (await getPosts()).filter((post) => !post.data.cover).map((post) => ({ params: { slug: post.id }, props: { post } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { data } = (props as { post: Post }).post;
  const png = await coverCardPng({ title: data.title, accent: data.coverCard?.accent, motif: data.coverCard?.motif });
  return new Response(png, { headers: { "Content-Type": "image/png" } });
};
