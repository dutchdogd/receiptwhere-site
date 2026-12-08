// /site.webmanifest, with its colours from the tokens (was public/site.webmanifest).
import type { APIRoute } from "astro";
import { color } from "../lib/brand";

const manifest = {
  name: "ReceiptWhere",
  short_name: "ReceiptWhere",
  description: "Every receipt. Read, checked, and ready when you need it.",
  start_url: "/",
  scope: "/",
  display: "browser",
  background_color: color("white"),
  theme_color: color("navy"),
  icons: [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
  ],
};

export const GET: APIRoute = () =>
  new Response(JSON.stringify(manifest, null, 2) + "\n", { headers: { "Content-Type": "application/manifest+json" } });
