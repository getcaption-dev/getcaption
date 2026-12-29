import Head from "next/head";
export default function Terms() {
  return (
    <main className="legal card">
      <Head>
        <title>Terms | GetCaption</title>
      </Head>
      <a href="/">← GetCaption</a>
      <h1>Terms & refunds</h1>
      <p>
        Use GetCaption only for products and materials you have the right to
        promote. Review copy before publishing. Check facts, pricing, trademarks
        and product claims. Outputs are drafts and sales results are not
        guaranteed.
      </p>
      <h3>Studio</h3>
      <p>
        Basic templates are free and unlimited. Sign in for AI when enabled. We
        reserve credits before an AI request. If the provider fails or we reject
        its output, we attempt to reverse that charge. If your balance still
        looks wrong, refresh it and contact support with the reference shown.
        Failed requests still count toward shared daily capacity and the
        six-attempt daily limit on requests using free credits. Wait at least
        five seconds between AI requests. Brand voices and saved projects stay
        on this browser.
      </p>
      <h3>Plans &amp; renewal</h3>
      <p>
        Free includes 3 AI credits daily and allows one AI translation daily
        within that budget. Generation or rewrite costs 1 credit, localization
        costs 2, and a paid six-channel campaign costs 5. Pro includes 500 per
        calendar month for $29.99 monthly or $287.90 annually. Business includes
        2,000 per calendar month for $69.99 monthly or $671.90 annually.
        Allowances reset at midnight in Korea and do not roll over. Annual plans
        reset on the first day of every month too. CSV export uses templates and
        is limited to 3, 200 or 1,000 products per file, respectively.
      </p>
      <p>
        When available, subscriptions automatically renew at the selected
        interval until cancelled in the billing portal. Cancellation keeps
        access through the paid period. Extra packs cost $6.99 for 50, $14.99
        for 150 or $39.99 for 500 credits, do not renew, and are used only after
        included credits run out. Extra credits carry over. Prices are in USD.
        Checkout shows applicable taxes and the final total. Polar will process
        payments once checkout is enabled. Keep your receipt.
      </p>
      <h3>Refunds and support</h3>
      <p>
        For a refund request or missing access, email{" "}
        <a href="mailto:getcaption.service@gmail.com">
          getcaption.service@gmail.com
        </a>{" "}
        with your order number. Do not send card details. A partial refund keeps
        access and renewal settings unchanged. A full refund removes the
        benefits of that order. For a fully refunded current subscription period
        we request immediate cancellation. Check the billing portal to confirm
        renewal has stopped and contact us if it is still active. Applicable
        consumer rights remain unaffected.
      </p>
    </main>
  );
}
