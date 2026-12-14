// Site facts used in meta and structured data. The co-founder is not named publicly
// (Chat, 2026-11-12); tools/check_names.py enforces it.
export const SITE = "https://receiptwhere.com";
export const ORG_ID = `${SITE}/#organization`;
// The one source for the Google Play listing (live since 14 Dec 2026), exactly as given:
// no tracking parameters. tools/check_live.py checks the Home #get link against it.
export const PLAY_URL = "https://play.google.com/store/apps/details?id=com.receiptwhere.app";

export const organization = {
  "@type": "Organization",
  "@id": ORG_ID,
  name: "DuoNex AI LLC",
  url: `${SITE}/`,
  logo: { "@type": "ImageObject", url: `${SITE}/icons/icon-512.png`, width: 512, height: 512 },
  email: "receipt@receiptwhere.com",
  address: { "@type": "PostalAddress", addressLocality: "Seattle", addressRegion: "WA", addressCountry: "US" },
  founder: { "@type": "Person", name: "Matthijs van Leeuwen" },
  brand: { "@type": "Brand", name: "ReceiptWhere" },
};

/** JSON for a <script type="application/ld+json"> data block, safe inside HTML. */
export function ldJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
