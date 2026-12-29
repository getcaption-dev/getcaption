import Head from "next/head";
import ToolLinks from "../components/ToolLinks";
import Ad from "../components/Ad";
export async function getServerSideProps({ req, res }) {
  res.setHeader("Cache-Control", "private,no-store");
  try {
    const { authReady, authOptions } = await import("../lib/auth");
    const { getServerSession } = await import("next-auth/next");
    const { membership } = await import("../lib/commerce.mjs");
    const session = authReady()
      ? await getServerSession(req, res, authOptions)
      : null;
    const show =
      !session ||
      (await membership(session.user.id, process.env)).plan === "free";
    return { props: { show } };
  } catch {
    return { props: { show: false } };
  }
}
export default function Guide({ show = true }) {
  return (
    <main className="legal card">
      <Head>
        <title>
          How to write product copy that shoppers can check | GetCaption
        </title>
        <meta
          name="description"
          content="A practical product copy checklist with examples for skincare, drinkware and matcha. Turn product facts into storefront copy, ads and searchable titles."
        />
      </Head>
      <a href="/">← GetCaption Studio</a>
      <h1>From a product spec to a useful storefront</h1>
      <p>
        A buyer looking at a listing wants to know what the product is, whether
        it fits their routine, and what comes in the box. Write down the answers
        before trying to make the copy catchy.
      </p>
      <h3>1. Separate facts from promises</h3>
      <p>
        Take a 30 ml serum with a water-based texture and a dropper. You can
        describe how the texture feels if you have tested it. A claim about a
        skin condition or a result within a week needs evidence. Remove it from
        the brief if you cannot back it up.
      </p>
      <blockquote>
        “Dew Drop Serum. A fragrance-free, water-based formula in a 30 ml
        dropper bottle.”
      </blockquote>
      <p>
        Each phrase gives the buyer something concrete to check. Add a photo of
        the dropper and an ingredient list next to this paragraph.
      </p>
      <h3>2. Change the angle across ads</h3>
      <p>
        Keep the product, audience and offer fixed. Change the opening line so
        you can tell which angle gets attention. For a lavender tumbler, try
        these three options.
      </p>
      <ul>
        <li>
          Occasion — “Heading out with iced coffee? Meet the Cloud Tumbler.”
        </li>
        <li>
          Feature — “A removable straw for the clean-up after your last sip.”
        </li>
        <li>Style — “Bring a little lavender to your morning coffee.”</li>
      </ul>
      <p>
        Compare clicks per impression and purchases per click for each version.
        A catchy opening that attracts the wrong audience can get more clicks
        and fewer sales.
      </p>
      <h3>3. Put the buying details in the title</h3>
      <p>
        For a drink mix, start with the product type and the search terms a
        returning customer would remember. Include the origin or serving format
        when it is accurate. Save sensory detail for the listing.
      </p>
      <blockquote>“Jeju Matcha Latte Mix · Single-serve sachets”</blockquote>
      <p>
        Then add a short line about flavor and preparation. If the pack contains
        only matcha, say that milk is added separately. This distinction can
        matter more to a shopper than a long list of adjectives.
      </p>
      <h3>Before you publish</h3>
      <p>
        Read the title on a phone. Verify every number against the label, remove
        unsupported comparisons, and check that the call to action matches the
        next screen. Export a text copy with the date so you can compare the
        next version.
      </p>
      <a href="/">Try these examples in the studio →</a>
      {show && (
        <>
          <Ad />
          <section className="notice">
            <strong>Reach online sellers</strong>
            <p>
              For sponsorship inquiries, include your brand, product and
              preferred dates.
            </p>
            <a href="mailto:getcaption.service@gmail.com?subject=GetCaption%20seller%20guide%20sponsorship">
              Ask about sponsoring this guide →
            </a>
          </section>
        </>
      )}
      <ToolLinks />
      <footer>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/contact">Contact</a>
      </footer>
    </main>
  );
}
