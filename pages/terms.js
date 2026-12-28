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
        Basic templates are free and unlimited. Sign in for AI when enabled.
        Each generation and rewrite uses one action, including provider failures
        after reservation. All plans share a service capacity of 100 requests
        per Korean calendar day. Brand voices and saved projects stay on this
        browser.
      </p>
      <h3>Plans &amp; renewal</h3>
      <p>
        Free includes 3 AI actions daily. Pro includes 300 per calendar month
        for $9.99 monthly or $95.90 annually. Business includes 1,500 per
        calendar month for $29.99 monthly or $287.90 annually. Allowances reset
        at midnight in Korea and do not roll over. Annual plans reset on the
        first day of every month too. CSV export uses templates and is limited
        to 3, 100 or 500 products per file, respectively.
      </p>
      <p>
        When available, subscriptions automatically renew at the selected
        interval until cancelled in the billing portal. Cancellation keeps
        access through the paid period. Extra packs cost $4.99 for 100 actions,
        do not renew, and are used only after included actions run out. Extra
        credits carry over. Prices are in USD. Checkout shows applicable taxes
        and the final total. Polar will process payments once checkout is
        enabled. Keep your receipt.
      </p>
      <h3>Refunds and support</h3>
      <p>
        For a refund request or missing access, email{" "}
        <a href="mailto:getcaption.service@gmail.com">
          getcaption.service@gmail.com
        </a>{" "}
        with your order number. Do not send card details. Refunded purchases
        lose access. Applicable consumer rights remain unaffected.
      </p>
    </main>
  );
}
