import type { NextConfig } from "next";

// Indexing is decided per deployment (same rule as src/shared/lib/site-url.ts#isIndexable):
// Vercel production, or a self-hosted production with SITE_INDEXABLE=true.
const indexable = process.env.VERCEL_ENV ? process.env.VERCEL_ENV === "production" : process.env.SITE_INDEXABLE === "true";

const NOINDEX = { key: "X-Robots-Tag", value: "noindex, nofollow" };

// Safe everywhere: no script-src/style-src, so Next.js, Supabase, GA4 and Speed Insights keep working.
// It only forbids framing, <base> hijacking and plugins. HSTS is set by Vercel for every domain.
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
];

const config: NextConfig = {
  typedRoutes: false,
  poweredByHeader: false,
  // This repository is one standalone app with its own package-lock.json. Without this, a lockfile
  // in a parent directory makes Next.js pick that directory as the root for file tracing.
  outputFileTracingRoot: __dirname,
  // Fonts read from disk: the Open Graph image route and the project brief PDF (client copy and workspace).
  // The brief also needs pdfkit's built-in font metrics: pdfkit (a Next.js server-external package, used by
  // @react-pdf/renderer) opens Helvetica as its default font on every new document and loads it lazily through
  // its package `imports` (`#standard-fonts/*`), which file tracing does not follow. Without these files every
  // brief failed on Vercel with "Cannot find module …/pdfkit/js/standard-fonts/Helvetica.cjs".
  outputFileTracingIncludes: {
    "/og": ["./src/site/og/fonts/**"],
    "/api/project-request/**": ["./src/domains/requests/pdf/fonts/**", "./node_modules/pdfkit/js/standard-fonts/**"],
    "/w/**": ["./src/domains/requests/pdf/fonts/**", "./node_modules/pdfkit/js/standard-fonts/**"],
  },
  // globalNotFound: one 404 page (app/global-not-found.tsx) for the several root layouts.
  // 4 MB: a project backup restored from its JSON file (Vercel accepts up to 4.5 MB per request).
  experimental: { serverActions: { bodySizeLimit: "4mb" }, globalNotFound: true },
  // Case pictures go through the image optimizer (src/site/img.ts): files in /public and case media uploaded
  // to Supabase Storage (public bucket only).
  images: {
    // WebP only: AVIF is smaller but slow to encode on demand, and the first visitor after a deploy would wait for
    // the cover (the largest paint) to be encoded.
    formats: ["image/webp"],
    remotePatterns: [{ protocol: "https", hostname: "**.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
  // A case renamed after it went live keeps its old address working.
  async redirects() {
    return [
      { source: "/:locale(uk|en)/cases/subscription-platform", destination: "/:locale/cases/neural-webcam", permanent: true },
      // The project itself was renamed too: old bookmarks into the notebook keep working.
      { source: "/w/:ws/p/subscription-platform/:path*", destination: "/w/:ws/p/neural-webcam/:path*", permanent: true },
      // The project's first Vercel address: one host for search engines (the other old ones redirect in Vercel → Domains).
      {
        source: "/:path*",
        has: [{ type: "host", value: "product-designer-workspace.vercel.app" }],
        destination: "https://fedorov-design.com.ua/:path*",
        permanent: true,
      },
    ];
  },
  // Case prototypes are static pages in public/prototypes; /prototypes/volta serves volta.html.
  // The site for AI agents (src/site/agents/markdown.ts, docs/SEO.md): every public page also as Markdown, at
  // the page URL plus .md (/uk.md, /uk/cases/<slug>.md) or at the page URL itself asked for with
  // `Accept: text/markdown`. Browsers never ask for Markdown, so visitors keep getting HTML. beforeFiles: checked
  // before the prerendered pages, which would answer the plain URL otherwise.
  async rewrites() {
    const md = (page: string) => `/md/:locale${page}`;
    const wantsMarkdown = [{ type: "header" as const, key: "accept", value: ".*text/markdown.*" }];
    const pages: [string, string][] = [["", ""], ["/about", "/about"], ["/cases", "/cases"], ["/cases/:slug([a-z0-9-]+)", "/cases/:slug"], ["/notes", "/notes"]];
    return {
      beforeFiles: [
        ...pages.map(([source, page]) => ({ source: `/:locale(uk|en)${source}.md`, destination: md(page) })),
        ...pages.map(([source, page]) => ({ source: `/:locale(uk|en)${source}`, has: wantsMarkdown, destination: md(page) })),
      ],
      afterFiles: [{ source: "/prototypes/:name([a-z0-9-]+)", destination: "/prototypes/:name.html" }],
      fallback: [],
    };
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // The private workspace and auth never go to search results (metadata says so too;
      // the header also covers redirects and route handlers).
      ...["/app", "/app/:path*", "/w/:path*", "/account", "/account/:path*", "/login", "/auth/:path*"].map((source) => ({
        source,
        headers: [NOINDEX],
      })),
      // Preview and development deployments: nothing is indexed.
      ...(indexable ? [] : [{ source: "/:path*", headers: [NOINDEX] }]),
    ];
  },
};

export default config;
