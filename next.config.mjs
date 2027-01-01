export default {
  env: {
    GC_NETLIFY_PRODUCTION:
      process.env.NETLIFY === "true" && process.env.CONTEXT === "production"
        ? "yes"
        : "no",
  },
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  devIndicators: false,
  async redirects() {
    return [{ source: "/about", destination: "/", permanent: true }];
  },
  async headers() {
    const scripts =
      process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
    const ads =
      process.env.NEXT_PUBLIC_ADS_ENABLED === "true"
        ? " https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.googleadservices.com https://*.googleapis.com"
        : "";
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self'" +
              scripts +
              ads +
              "; style-src 'self' 'unsafe-inline'; img-src 'self' data:" +
              ads +
              "; connect-src 'self'" +
              ads +
              "; frame-src 'self'" +
              ads +
              "; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://accounts.google.com",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};
