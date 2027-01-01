// Title tags and og:title (Matthijs, 2027-01-01, after Bing's "title too long"):
// the page's own title is kept as written, and the site suffix is added only when
// title + suffix fit in TITLE_MAX characters. tools/check_img_alt.py fails a build
// with a title over TITLE_MAX that still ends in a suffix.
export const TITLE_MAX = 60;

export function pageTitle(title: string, suffix = ": ReceiptWhere"): string {
  const full = `${title}${suffix}`;
  return full.length <= TITLE_MAX ? full : title;
}
