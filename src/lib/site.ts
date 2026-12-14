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

/** The app (Chat, 2026-12-13): plans and prices as on /pricing/ and in the Terms.
    No ratings or reviews. */
export const mobileApplication = {
  "@type": "MobileApplication",
  "@id": `${SITE}/#app`,
  name: "ReceiptWhere",
  url: `${SITE}/`,
  operatingSystem: "Android",
  applicationCategory: "BusinessApplication",
  publisher: { "@id": ORG_ID },
  offers: [
    { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
    { "@type": "Offer", name: "ReceiptWhere, monthly", price: "2.99", priceCurrency: "USD",
      priceSpecification: { "@type": "UnitPriceSpecification", price: "2.99", priceCurrency: "USD", billingDuration: "P1M" } },
    { "@type": "Offer", name: "ReceiptWhere, yearly", price: "24.99", priceCurrency: "USD",
      priceSpecification: { "@type": "UnitPriceSpecification", price: "24.99", priceCurrency: "USD", billingDuration: "P1Y" } },
  ],
  installUrl: PLAY_URL,
  sameAs: [PLAY_URL],
};

/** JSON for a <script type="application/ld+json"> data block, safe inside HTML. */
export function ldJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
