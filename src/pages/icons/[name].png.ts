// /icons/icon-192.png and /icons/icon-512.png: web manifest icons, rendered at build
// time from the single mark source on the app-icon tile (src/lib/brand.ts).
// favicon.ico / apple-touch-icon.png / favicon.svg are protected files and stay as
// they are; this build checks favicon.svg still matches the mark source.
import type { APIRoute, GetStaticPaths } from "astro";
import { assertFaviconInSync, markSvg } from "../../lib/brand";
import { svgPng } from "../../lib/og";

assertFaviconInSync();

export const getStaticPaths = (() =>
  [192, 512].map((size) => ({ params: { name: `icon-${size}` }, props: { size } }))) satisfies GetStaticPaths;

const ICON_SVG = markSvg({ tile: true, attrs: 'width="100" height="100"', newline: true });

export const GET: APIRoute = async ({ props }) => {
  const png = await svgPng(ICON_SVG, (props as { size: number }).size);
  return new Response(png, { headers: { "Content-Type": "image/png" } });
};
