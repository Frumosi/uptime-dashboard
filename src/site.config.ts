/**
 * SITE SETTINGS. Turn a plugin off by setting it to false.
 */
export const siteConfig = {
  name: "Uptime Dashboard",
  description: "Live status, uptime history and response times for my websites, checked every 5 minutes.",
  // Your live address (no trailing slash). Used by SEO, sitemap, badges and alert links.
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  // Where down/recovered alerts are emailed.
  alertEmail: process.env.ALERT_EMAIL ?? "",
  // Shown in the footer.
  repoUrl: "https://github.com/Frumosi/uptime-dashboard",

  nav: [
    { label: "Status", href: "/" },
    { label: "Admin", href: "/admin" },
  ],

  plugins: {
    analytics: true, // page-view tracking (needs an analytics ID in .env)
    email: true, // email alerts when a site goes down or recovers (needs RESEND_API_KEY)
    auth: true, // password-protected /admin area for adding monitors
  },
} as const;

export type SiteConfig = typeof siteConfig;
