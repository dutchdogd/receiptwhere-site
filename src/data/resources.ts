// /resources/: "Help for small businesses" (Chat, 2026-12-13). Text links only: no
// logos, badges or embeds. External links are official canonical URLs without
// tracking parameters; the page renders them with rel="noopener". Each sentence says
// what the reader finds there (DRAFT: Matthijs approves the sentences before merge).
//
// Re-check every link before changing LINKS_CHECKED: final URL after redirects and
// status, in a real browser (several of these sites redirect in the page itself).

/** Month and year the links were last checked; shown in the page footer. */
export const LINKS_CHECKED = "December 2026";

export interface ResourceLink { label: string; href: string; text: string }
export interface ResourceSection { id: string; title: string; intro?: string; links: ResourceLink[] }

export const RESOURCES: ResourceSection[] = [
  // Our guides at the top (Chat, 2026-12-20); each sentence is the guide's approved
  // description.
  {
    id: "guides",
    title: "Guides",
    links: [
      { label: "The complete guide to business receipts", href: "/guides/receipts/",
        text: "Everything small business owners need to know about receipts: what a receipt proves, what to keep, how long, paper or digital, how to organize them, and how to be ready for tax time." },
    ],
  },
  // The program next; sentence approved by Chat (2026-12-18).
  {
    id: "courses",
    title: "Free courses",
    links: [
      { label: "Smart Business Records Program", href: "/courses/",
        text: "Our two free courses: keep your business records right from day one, then put them to work. A free certificate for each, and no ReceiptWhere account required." },
    ],
  },
  {
    id: "advice",
    title: "Free advice and mentoring",
    links: [
      { label: "SCORE", href: "https://www.score.org/",
        text: "Free one-on-one mentoring from experienced business volunteers, in person or online." },
      { label: "U.S. Small Business Administration (SBA)", href: "https://www.sba.gov/",
        text: "The federal agency for small businesses: guides to planning, starting and running a business, and information on SBA-backed loans." },
      { label: "America's SBDC", href: "https://americassbdc.org/",
        text: "Small Business Development Centers offer free advising and low-cost training; find the center near you." },
      { label: "Women's Business Centers and Veterans Business Outreach Centers", href: "https://www.sba.gov/counseling/local-assistance/resource-partners/",
        text: "SBA's page on its local partners, with finders for a Women's Business Center or a Veterans Business Outreach Center near you." },
    ],
  },
  {
    id: "irs",
    title: "Taxes and records (IRS)",
    links: [
      { label: "Small Business and Self-Employed Tax Center", href: "https://www.irs.gov/businesses/small-businesses-self-employed",
        text: "The IRS starting point for business taxes: filing, payments, employment taxes and forms." },
      { label: "Publication 583, Starting a Business and Keeping Records", href: "https://www.irs.gov/forms-pubs/about-publication-583",
        text: "What records to keep when you start a business, how to keep them, and the basic taxes you may owe." },
      { label: "Publication 334, Tax Guide for Small Business", href: "https://www.irs.gov/publications/p334",
        text: "Income, expenses and self-employment tax for sole proprietors who file Schedule C." },
      { label: "Publication 527, Residential Rental Property", href: "https://www.irs.gov/publications/p527",
        text: "How rental income and expenses are reported, including depreciation of a rental home." },
      { label: "Publication 587, Business Use of Your Home", href: "https://www.irs.gov/publications/p587",
        text: "Whether you can deduct part of your home as a business expense, and how to work it out." },
      { label: "Publication 946, How To Depreciate Property", href: "https://www.irs.gov/publications/p946",
        text: "How to recover the cost of equipment, vehicles and buildings over time." },
      { label: "How long should I keep records?", href: "https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records",
        text: "The IRS's own answer on how long to keep tax records, from 3 years to longer in some cases." },
      { label: "Get an employer identification number (EIN)", href: "https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number",
        text: "Apply for an EIN directly with the IRS. It is free; you don't need to pay a third-party site." },
    ],
  },
  {
    id: "tax-help",
    title: "Free tax help",
    links: [
      { label: "VITA and TCE free tax preparation", href: "https://www.irs.gov/individuals/free-tax-return-preparation-for-qualifying-taxpayers",
        text: "IRS-certified volunteers prepare tax returns for free for people who qualify, including many with modest incomes and people 60 and older." },
      { label: "Taxpayer Advocate Service", href: "https://www.taxpayeradvocate.irs.gov/",
        text: "An independent office within the IRS that can help when a tax problem isn't being solved through normal channels." },
    ],
  },
  {
    id: "state",
    title: "Your state",
    intro: "Registering a business, state tax IDs, and licenses and permits work differently in each state.",
    links: [
      { label: "SBA: register your business and apply for licenses and permits", href: "https://www.sba.gov/counseling/launch-your-business/",
        text: "SBA's guide to registering your business, getting federal and state tax IDs, and the licenses and permits you may need." },
    ],
  },
  {
    id: "receiptwhere",
    title: "From ReceiptWhere",
    links: [
      { label: "FAQ", href: "/faq/",
        text: "Answers to common questions about ReceiptWhere, scanning receipts and how long to keep them." },
      { label: "Blog", href: "/blog/",
        text: "Practical articles on receipts, records and small-business paperwork." },
    ],
  },
];
