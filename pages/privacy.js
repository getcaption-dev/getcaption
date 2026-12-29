import Head from "next/head";
export default function Privacy() {
  return (
    <main className="legal card">
      <Head>
        <title>Privacy | GetCaption</title>
      </Head>
      <a href="/">← GetCaption</a>
      <h1>Privacy</h1>
      <h3>Product details</h3>
      <p>
        Basic mode builds copy in your browser. Saving a set uses local storage
        on this device. Anyone using this browser profile can see saved sets.
        Remove them from Library or clear site data. Signing out does not remove
        them.
      </p>
      <h3>Accounts & services</h3>
      <p>
        Standard editing in Photo studio and Design page stays in this browser.
        AI backgrounds send only a scene choice to our server. OpenAI generates
        an empty background and your browser adds your product. If you confirm
        an AI studio reshoot, we send a 768 × 768 preview of the studio canvas
        through our server to OpenAI for editing. Downloads include the visible
        photo and copy. Saving to Library keeps the text only, so download the
        design before leaving the page.
      </p>
      <p>
        When you select a product photo, your browser prepares a square preview.
        Analyze photo sends the resized pixels through our server to OpenAI. We
        do not save photos in our database or your Library. The original file
        name and metadata stay on your device. Avoid photos with faces or
        private details. Review suggested product details before saving or
        publishing them.
      </p>
      <p>
        Google sign-in uses your profile, email and account identifier to create
        a session. Session cookies keep you signed in. Netlify hosts the site
        and can process request metadata, including IP addresses. AI requests
        send the brief or selected text to OpenAI. Leave out confidential and
        personal data. Free CSV previews and exports run in your browser. Paid
        catalog exports send product rows to our server to prepare your file. We
        do not save those rows in our database.
      </p>
      <h3>Usage & purchases</h3>
      <p>
        We use Supabase for daily counts under a pseudonymous account
        identifier. Current allowance counters, credit balances and subscription
        records are retained to administer your account. To reverse failed AI
        charges, we record a request ID, account reference, date, usage type and
        credit amounts without the product text. Entries older than seven
        calendar days are removed on the next AI reservation. Brand voices are
        stored in this browser and included in AI requests when selected. When
        checkout is enabled, Polar will handle payments. We retain order
        identifiers, account references and refund status to verify access. We
        do not collect card numbers.
      </p>
      <h3>Ads</h3>
      <p>
        Where enabled, Google AdSense and its partners may use cookies or device
        information for advertising and measurement. See{" "}
        <a href="https://policies.google.com/technologies/partner-sites">
          Google’s data practices
        </a>
        . Use the consent controls where available.
      </p>
      <h3>Contact</h3>
      <p>
        For access or deletion requests contact{" "}
        <a href="mailto:getcaption.service@gmail.com">
          getcaption.service@gmail.com
        </a>
        .
      </p>
    </main>
  );
}
