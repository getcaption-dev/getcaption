# GetCaption

Product copy studio for online sellers. The default experience generates editable copy using local English and Korean templates. Examples include curated copy. The library uses browser local storage.

## Run locally

Use Node 22 and npm. Run `npm ci`, `npm test`, `npm run build`, then `npm start`. Run `npm run test:browser` after building with Google Chrome installed. `npm run preview` writes a self-contained offline sample one directory above this project.

## Deployment

Deploy the Next.js project through Vercel. Use the canonical HTTPS origin as NEXTAUTH_URL without a trailing slash. Use separate preview credentials and databases. Only variables explicitly prefixed NEXT_PUBLIC are intended for the browser. Never put real keys in the repository. See .env.example for names.

- Login needs Google OAuth web credentials, the callback path /api/auth/callback/google and a strong NEXTAUTH_SECRET with at least 32 characters. Use a dedicated Google project.
- Apply db/quota.sql before db/orders.sql in a dedicated Supabase project. quota.sql also revokes access by public client roles to the two old usage tables if present. Review other consumers before applying. Supply the server-only Supabase secret and HTTPS URL. The service role is privileged. Keep it out of browser code.
- AI is off by default. Enable AI_ENABLED only with a new scoped project key, billing controls and quota tests in place. All endpoints reserve before sending. Set a stable ACCOUNT_SECRET before enabling AI. Free includes 3 calls per Korean day, Pro and Business include 300 and 1500 per Korean calendar month. There are, five seconds between reservations and 100 daily globally. A failed upstream call counts. Limits cap requests, not money. Use the deployment firewall for traffic limits.
- Configure separate USD Lemon Squeezy variants for Pro ($9.99 monthly, $95.90 annually), Business ($29.99 monthly, $287.90 annually) and a one-time 100 credit pack ($4.99). Use exact variant IDs from .env.example and a dedicated store. No discounts, quantity changes, trials or setup fees. Use STORE_MODE=test with a separate database before live. Test all lifecycles before enabling paid traffic, including signed order and subscription events in either order, customer portal changes, refunds, renewals and stale events. Subscribe /api/billing/webhook to order_created, order_refunded, subscription_created, subscription_updated, subscription_cancelled, subscription_resumed, subscription_expired, subscription_paused, subscription_unpaused and subscription_payment_refunded. Use a separate random signing secret at least 24 characters long. An initial order AND matching active subscription are required. A partial refund also revokes access. The server checks status and expiry on every request. AI must be enabled before checkout. An earlier unreleased single-purchase prototype has no entitlement migration.
- Configure the 100 global daily cap in db/orders.sql against available funding and subscriber volume before live sales. Ensure the billing portal, model availability, canonical www origin and Google redirects work in staging.
- AdSense is optional and only included on /guide. The public publisher ID is in lib/publisher.mjs. Set the slot ID to enable serving after approval. Validate ads.txt, site approval, privacy notices and required consent management before setting NEXT_PUBLIC_ADS_ENABLED=true and rebuilding. Review CSP and ad delivery with your actual provider configuration.
- Validate privacy, support, tax and refund information before accepting customers. Never enable untested checkout or advertising. Disable the affected feature and redeploy if a dependency fails. Do not reactivate the retired deployment's API key.
