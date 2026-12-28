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
        Basic templates are free. AI is optional, capacity limited and may be
        unavailable. Up to five AI attempts per signed-in account per Korean
        calendar day, including rewrites and provider errors. Saved work stays
        in your browser. Export a backup.
      </p>
      <h3>Catalog Pro</h3>
      <p>
        When available, a single purchase unlocks template-based CSV export for
        your Google account, up to 100 products per file. No recurring fees or
        additional AI credits. The final price and applicable taxes appear at
        checkout. Lemon Squeezy processes the sale. Keep your order receipt.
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
