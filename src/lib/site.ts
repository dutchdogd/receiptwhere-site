// Site facts used in meta and structured data. The co-founder is not named publicly
// (Chat, 2026-11-12); tools/check_names.py enforces it.
export const SITE = "https://receiptwhere.com";
export const ORG_ID = `${SITE}/#organization`;
// The one source for the Google Play listing (live since 14 Dec 2026), exactly as given:
// no tracking parameters. tools/check_live.py checks the Home #get link against it.
export const PLAY_URL = "https://play.google.com/store/apps/details?id=com.receiptwhere.app";
// The launch flip: the full site and the Google Play link went live on Mon 14 Dec 2026.
// Home's WebPage datePublished (Chat, 2026-12-18).
export const SITE_LAUNCHED = "2026-12-14";
export const FOUNDER_ID = `${SITE}/#founder`;
export const FOUNDER_NAME = "Matthijs van Leeuwen";
export const FOUNDER_LINKEDIN = "https://www.linkedin.com/in/matthysvanleeuwen/";
// The approved founder text (Chat, 2026-12-18), verbatim: About's "Who's behind
// ReceiptWhere" and the /courses/ founder line both use it, so they cannot drift apart.
export const FOUNDER_BIO = "ReceiptWhere is built by Matthijs van Leeuwen, founder of DuoNex AI LLC in the Seattle area. He holds master's degrees in business economics and fiscal economics, spent eight years leading product management for financial applications at a major ERP provider, and has taught finance and taxation.";

// The Smart Business Records Program (Chat, 2026-12-18): the two free courses, with
// their hub at /courses/. Use this exact name everywhere.
export const PROGRAM_NAME = "Smart Business Records Program";
export const PROGRAM_PATH = "/courses/";
export const PROGRAM_ID = `${SITE}${PROGRAM_PATH}#program`;

export const organization = {
  "@type": "Organization",
  "@id": ORG_ID,
  name: "DuoNex AI LLC",
  url: `${SITE}/`,
  logo: { "@type": "ImageObject", url: `${SITE}/icons/icon-512.png`, width: 512, height: 512 },
  email: "receipt@receiptwhere.com",
  address: { "@type": "PostalAddress", addressLocality: "Seattle", addressRegion: "WA", addressCountry: "US" },
  founder: { "@id": FOUNDER_ID },
  brand: { "@type": "Brand", name: "ReceiptWhere" },
  // Exactly these three (Chat, 2026-12-18); tools/check_live.py checks the list.
  sameAs: [
    "https://www.youtube.com/@ReceiptWhere",
    "https://www.linkedin.com/showcase/receiptwhere/",
    PLAY_URL,
  ],
};

/** The founder (Chat, 2026-12-18): emitted wherever the Organization is, so each page
    has one Organization and one Person, linked by @id. */
export const founder = {
  "@type": "Person",
  "@id": FOUNDER_ID,
  name: FOUNDER_NAME,
  url: `${SITE}/about/`,
  jobTitle: "Founder",
  worksFor: { "@id": ORG_ID },
  sameAs: [FOUNDER_LINKEDIN],
};

/** The app (Chat, 2026-12-13): plans and prices as on /pricing/ and in the Terms.
    No ratings or reviews. Chat, 2026-12-20: typed as MobileApplication and
    SoftwareApplication; each offer's receipt limit worded as on /pricing/; the four
    app screens from /press/ as screenshot; emitted on Home and on /pricing/. */
export const mobileApplication = {
  "@type": ["MobileApplication", "SoftwareApplication"],
  "@id": `${SITE}/#app`,
  name: "ReceiptWhere",
  url: `${SITE}/`,
  operatingSystem: "Android",
  applicationCategory: "BusinessApplication",
  publisher: { "@id": ORG_ID },
  offers: [
    { "@type": "Offer", name: "Free", description: "Up to 50 receipts a month", price: "0", priceCurrency: "USD" },
    { "@type": "Offer", name: "ReceiptWhere, monthly", description: "Up to 300 receipts a month", price: "2.99", priceCurrency: "USD",
      priceSpecification: { "@type": "UnitPriceSpecification", price: "2.99", priceCurrency: "USD", billingDuration: "P1M" } },
    { "@type": "Offer", name: "ReceiptWhere, yearly", description: "Up to 300 receipts a month", price: "24.99", priceCurrency: "USD",
      priceSpecification: { "@type": "UnitPriceSpecification", price: "24.99", priceCurrency: "USD", billingDuration: "P1Y" } },
  ],
  screenshot: ["1-capture", "2-detail", "3-business", "4-projects"].map((s) => `${SITE}/press/receiptwhere-screen-${s}.jpg`),
  installUrl: PLAY_URL,
  sameAs: [PLAY_URL],
};

/** The product demo (Chat, 2026-12-15): self-hosted under public/media/, never an
    embedded player (no third-party script or cookie; Privacy Policy section 8). The
    YouTube copy is only a plain link. tools/check_live.py checks the three files.
    YOUTUBE_ID: null until the synthetic cut is on YouTube (Chat, 2026-12-17); while it is
    null there is no "Watch on YouTube" link and no sameAs in the VideoObject.
    No embedUrl (Search Console, 2026-12-24: "Video isn't on a watch page" for the
    embed URL): as on the articles, the watch URL is the link and the sameAs. */
const YOUTUBE_ID: string | null = "tRn5J1InUUw";
export const DEMO = {
  mp4: "/media/receiptwhere-demo.mp4",
  captions: "/media/receiptwhere-demo.en.vtt",
  poster: "/media/receiptwhere-demo-poster.jpg",
  youtube: YOUTUBE_ID ? `https://www.youtube.com/watch?v=${YOUTUBE_ID}` : null,
  seconds: 55,
};

/** VideoObject for the demo. Data only: no player is embedded. No ratings. */
// Its watch page /videos/receiptwhere-demo/ (Matthijs, 2026-12-24) is @id, url and
// mainEntityOfPage, as for the article videos (src/lib/video.ts).
export const demoVideo = {
  "@type": "VideoObject",
  "@id": `${SITE}/videos/receiptwhere-demo/#video`,
  url: `${SITE}/videos/receiptwhere-demo/`,
  mainEntityOfPage: `${SITE}/videos/receiptwhere-demo/`,
  name: "ReceiptWhere demo",
  description: "ReceiptWhere reads the store, date, total, tax and card, and checks that the numbers add up.",
  thumbnailUrl: `${SITE}${DEMO.poster}`,
  uploadDate: "2026-12-17T08:44:00Z", // merge 7e3b7bc (site-video), 2026-12-17T08:43:37Z; was "2026-12-15"
  duration: `PT${DEMO.seconds}S`,
  contentUrl: `${SITE}${DEMO.mp4}`,
  ...(DEMO.youtube ? { sameAs: DEMO.youtube } : {}),
  inLanguage: "en-US",
  publisher: { "@id": ORG_ID },
};

/** JSON for a <script type="application/ld+json"> data block, safe inside HTML. */
export function ldJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
