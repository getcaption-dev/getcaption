# GetCaption

Product copy studio for online sellers. The default experience generates editable copy using local English and Korean templates. Examples include curated copy. The library uses browser local storage.

## Run locally

Use Node 22 and npm. Run `npm ci`, `npm test`, `npm run build`, then `npm start`. Run `npm run test:browser` after building with Google Chrome installed. `npm run preview` writes a self-contained offline sample one directory above this project.

## Deployment

Deploy the Next.js project through Vercel. Use the canonical HTTPS origin as NEXTAUTH_URL without a trailing slash. Use separate preview credentials and databases. Only variables explicitly prefixed NEXT_PUBLIC are intended for the browser. Never put real keys in the repository. See .env.example for names.

- Login needs Google OAuth web credentials, the callback path /api/auth/callback/google and a strong NEXTAUTH_SECRET with at least 32 characters. Use a dedicated Google project.
- Apply db/quota.sql before db/orders.sql in a dedicated Supabase project. quota.sql also revokes access by public client roles to the two old usage tables if present. Review other consumers before applying. Supply the server-only Supabase secret and HTTPS URL. The service role is privileged. Keep it out of browser code.
- AI is off by default. Enable AI_ENABLED only with a new scoped project key, billing controls and quota tests in place. All endpoints reserve before sending. Up to five user calls per Korean day, five seconds between reservations and 100 daily globally. A failed upstream call counts. Limits cap requests, not money. Use the deployment firewall for traffic limits.
- Catalog Pro is an optional one-time USD 19 purchase. Configure a matching single-quantity Lemon Squeezy variant. Use STORE_MODE=test first. Set a separate stable random ACCOUNT_SECRET before any purchase. Changing this secret changes account mappings. Register order_created and order_refunded with /api/billing/webhook. Set a random webhook secret of at least 24 characters. Disable discounts, other variants and quantity changes. Full and partial refunds disable the associated order. Test the checkout, refund and account using the sandbox before switching to live credentials. A browser redirect cannot grant access.
- AdSense is optional and only included on /guide. Set publisher and slot IDs. Validate ads.txt, site approval, privacy notices and required consent management before setting NEXT_PUBLIC_ADS_ENABLED=true and rebuilding. Review CSP and ad delivery with your actual provider configuration.
- Validate privacy, support, tax and refund information before accepting customers. Never enable untested checkout or advertising. Disable the affected feature and redeploy if a dependency fails. Do not reactivate the retired deployment's API key.
