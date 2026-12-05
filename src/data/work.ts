/** One story page in src/pages/work/. Its hero, the Work page and the share block read from here. */
export type CaseStudy = {
  label: string;
  href: string;
  /** The hook: two sentences, shown under the title and on the Work page. */
  summary: string;
  role: string;
  years: string;
  team: { label: "Client" | "Team"; value: string };
  stage: string;
  stack: string[];
  /** One standout fact for the Work page. */
  fact: string;
  live: { label: string; href: string };
  exhibit: { src: string; caption: string };
};

export type WorkItem = {
  year: string;
  name: string;
  caseNotes: CaseStudy[];
};

export const work: WorkItem[] = [
  {
    year: "2026",
    name: "Receipts",
    caseNotes: [
      {
        label: "Receipts",
        href: "/work/receipts",
        summary:
          "Show Receipts a hairstyle, keep the details you care about, like the cornrows or the colour, and it finds stylists whose real work matches. Every result says why it appeared.",
        role: "Lead engineer",
        years: "2026",
        team: { label: "Team", value: "Me, leading coding agents" },
        stage: "Preview access",
        stack: ["Go", "ConnectRPC", "Postgres", "pgvector", "Voyage"],
        fact: "100+ beta users; 2,091 eval cases built with providers and customers",
        live: { label: "receipts.beauty", href: "https://receipts.beauty" },
        exhibit: {
          src: "/exhibits/receipts-photo-search.webp",
          caption: "Searching with a photo: pick a look, then see who has done that work.",
        },
      },
    ],
  },
  {
    year: "2025–26",
    name: "Fête Finder",
    caseNotes: [
      {
        label: "Fête Finder",
        href: "/work/fete-finder",
        summary:
          "Fête de la Musique fills Paris with free music for one night, and Fête Finder helps people find their night, plan a route and keep it when the signal drops. In June 2026 it had about 10,900 unique visitors, and 2,601 people had signed up.",
        role: "Product Engineer",
        years: "2025–26",
        team: { label: "Client", value: "Out Of Office Collective" },
        stage: "Live, 2026 archive",
        stack: ["Next.js", "Postgres", "MapLibre", "Railway"],
        fact: "About 10,900 unique visitors and 2,601 sign-ups, June 2026",
        live: {
          label: "fete.outofofficecollective.co.uk",
          href: "https://fete.outofofficecollective.co.uk",
        },
        exhibit: {
          src: "/exhibits/fete-recap.webp",
          caption: "The 2026 recap page, with the route of the night drawn over Paris.",
        },
      },
    ],
  },
  {
    year: "2025–26",
    name: "Milk & Henny",
    caseNotes: [
      {
        label: "Milk & Henny",
        href: "/work/milk-and-henny",
        summary:
          "One site runs the whole night: the ticket, the door, games on the TV with phones as controllers, and the photos afterwards. I host the parties, so I built it not to break when the night gets messy.",
        role: "Founder, host and engineer",
        years: "2025–26",
        team: { label: "Client", value: "My own parties" },
        stage: "Live",
        stack: ["TanStack Start", "Postgres", "Redis", "Stripe", "Railway"],
        fact: "119 tickets, offline door scanning",
        live: { label: "milkandhenny.com", href: "https://milkandhenny.com" },
        exhibit: {
          src: "/exhibits/milk-event.webp",
          caption: "An event page: details, tickets and, once it sells out, a waitlist.",
        },
      },
    ],
  },
  {
    year: "2024–26",
    name: "Jisc",
    caseNotes: [
      {
        label: "Open Policy Finder",
        href: "/work/open-policy-finder",
        summary:
          "Researchers use Open Policy Finder to check where they can publish open access, and on what terms. At Jisc I led its data and search work: search moved from Elasticsearch into PostgreSQL, and the help pages moved onto a small CMS the content team runs themselves.",
        role: "Senior Software Developer",
        years: "At Jisc, 2024–26",
        team: { label: "Team", value: "Jisc · Sherpa" },
        stage: "Live service",
        stack: ["Next.js", "React", "PostgreSQL", "Directus"],
        fact: "Data quality above 90%, Elasticsearch retired",
        live: {
          label: "openpolicyfinder.jisc.ac.uk",
          href: "https://openpolicyfinder.jisc.ac.uk",
        },
        exhibit: {
          src: "/exhibits/opf-home.webp",
          caption: "The Open Policy Finder home page and journal search.",
        },
      },
      {
        label: "The Jisc website",
        href: "/work/jisc-website",
        summary:
          "Most people meet Jisc through jisc.ac.uk, and it was going down at least once a day. I led its move to AWS Fargate, then built the Wagtail components, migrations and homepage carousel the content team publishes with.",
        role: "Senior Software Developer",
        years: "At Jisc, 2024–26",
        team: { label: "Team", value: "Jisc · Digital Experience" },
        stage: "Live service",
        stack: ["Wagtail", "Next.js", "ECS Fargate", "RDS", "Terraform", "Playwright"],
        fact: "No downtime after the Fargate move",
        live: { label: "jisc.ac.uk", href: "https://www.jisc.ac.uk" },
        exhibit: {
          src: "/exhibits/jisc-home.webp",
          caption: "The jisc.ac.uk home page: edited in Wagtail, presented by Next.js.",
        },
      },
    ],
  },
];

/** Every story page in reading order; a page's exhibit letter is its place here (A, B, …). */
export const caseStudies = work.flatMap((item) => item.caseNotes);

export const exhibitMark = (href: string) =>
  String.fromCharCode(
    65 +
      Math.max(
        0,
        caseStudies.findIndex((note) => note.href === href),
      ),
  );

/**
 * Old case-study URLs and where they live now; the build turns this into 301s
 * (scripts/generate-redirects.mjs) and <Cite> resolves it. The nine topic
 * pages merged into one story per project in November 2026; the Jisc story
 * then split into Open Policy Finder and the Jisc website.
 */
export const legacyCaseStudies: Record<string, string> = {
  "/work/fete-finder-discovery": "/work/fete-finder#how-it-works",
  "/work/fete-finder-operations": "/work/fete-finder#under-the-hood",
  "/work/milk-and-henny-operations": "/work/milk-and-henny#how-it-works",
  "/work/milk-and-henny-games": "/work/milk-and-henny#games",
  "/work/milk-and-henny-media": "/work/milk-and-henny#photos",
  "/work/receipts-discovery": "/work/receipts#how-it-works",
  "/work/receipts-platform": "/work/receipts#under-the-hood",
  "/work/jisc": "/work/open-policy-finder",
};

/** Resolves a case-study path, or a legacy one, to its note and the exact link to use. */
export const resolveCaseStudy = (href: string) => {
  const target = legacyCaseStudies[href] ?? href;
  const path = target.split("#")[0];
  const note = caseStudies.find((caseNote) => caseNote.href === path);
  return note ? { note, href: target } : undefined;
};

export const getCaseStudy = (href: string) => resolveCaseStudy(href)?.note;

export const getRelatedCaseStudies = (href: string) => {
  const parent = work.find((item) => item.caseNotes.some((caseNote) => caseNote.href === href));

  return parent?.caseNotes.filter((caseNote) => caseNote.href !== href) ?? [];
};
