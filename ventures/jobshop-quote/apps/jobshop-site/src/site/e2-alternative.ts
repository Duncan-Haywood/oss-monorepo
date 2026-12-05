// The facts behind /e2-shop-system-alternative. Every statement about E2 (E2 Shop System, E2 SHOP, E2 MFG)
// and JobBOSS² is read from ECI Software Solutions' own public pages, with the page and the date it was
// read, so a later run can re-check each one before changing it (portfolio/monetization/bets.md:
// "re-check a price on the vendor's page before pricing against it"). Nothing here is from a review
// site, a forum or a guess about ECI's plans: the page never says E2 is discontinued or reaches end of
// life, because ECI's pages do not say that. They say E2 MFG is "for existing customers" and that
// JobBOSS² is ECI's "go-forward" ERP for job shops, combining JobBOSS and E2 SHOP.
// The Job Shop Quote side says only what the hosted app does today; switched-off parts follow LAUNCH.

export const E2_READ = "2026-12-01";

export interface E2Source {
  label: string;
  url: string;
}

const ECI = "https://www.ecisolutions.com/";

export const E2_SOURCES = {
  mfg: { label: "ECI's E2 MFG page", url: `${ECI}products/e2-mfg/` },
  acquisition: {
    label: "ECI's press release on the Shoptech acquisition (2020-11-10)",
    url: `${ECI}news/eci-software-solutions-completes-acquisition-of-shoptech-industrial-software/`,
  },
  launch: {
    label: "ECI's JobBOSS² launch press release (2021-05-04)",
    url: `${ECI}news/eci-launches-jobboss2-a-new-cloud-native-erp-for-small-and-medium-manufacturers/`,
  },
  migration: {
    label: "ECI's JobBOSS² migration webinar page",
    url: `${ECI}event/manufacturing/jobboss2-migration-webinar-november-2025/`,
  },
  events: {
    label: "ECI's customer-only events for E2 MFG",
    url: `${ECI}customer-center/events/manufacturing/e2-mfg/`,
  },
  shoptech: { label: "shoptech.com", url: "https://www.shoptech.com/" },
} as const satisfies Record<string, E2Source>;

/** One dated fact about where E2 stands, as ECI's own page states it on E2_READ. */
export interface E2Fact {
  /** When it happened, as the source dates it, or "Now" for what the page says today. */
  when: string;
  fact: string;
  source: keyof typeof E2_SOURCES;
}

export const E2_FACTS: readonly E2Fact[] = [
  {
    when: "November 2020",
    fact: "ECI Software Solutions completed its acquisition of Shoptech Industrial Software, the Glastonbury, Connecticut maker of E2, and put it in ECI's Manufacturing Division. Terms were not disclosed.",
    source: "acquisition",
  },
  {
    when: "May 2021",
    fact: "ECI launched JobBOSS² as its “go-forward cloud-based ERP for the job shop and make-to-order segment”, “combining the strengths of existing ERP products, JobBOSS and E2 SHOP”.",
    source: "launch",
  },
  {
    when: "Now",
    fact: "ECI's manufacturing products list leads with JobBOSS² and lists E2 MFG as “Shop management software for small to mid-sized businesses (for existing customers)”; the E2 MFG page is headed “E2 MFG for Existing Customers” and sits under Customer Support.",
    source: "mfg",
  },
  {
    when: "Now",
    fact: "shoptech.com, the old home of E2, opens ECI's JobBOSS² page.",
    source: "shoptech",
  },
  {
    when: "Now",
    fact: "ECI runs migration webinars that invite existing customers onto JobBOSS², “the next-generation platform built to support your business well into 2026 and beyond” (that page addresses JobBOSS customers).",
    source: "migration",
  },
];

/** What ECI's E2 MFG page says E2 MFG includes, as written there on E2_READ. */
export const E2_MFG_FEATURES: readonly string[] = [
  "accounting",
  "job costing and tracking",
  "quality control",
  "purchasing",
  "estimating",
  "project scheduling",
  "shipping",
];
