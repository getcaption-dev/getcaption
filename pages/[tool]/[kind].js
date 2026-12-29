import Head from "next/head";
import { useState } from "react";
import { Copy, RotateCcw } from "lucide-react";
import ToolLanguages, { slugs, pathFor } from "../../components/ToolLanguages";
import { copyByLanguage } from "../../lib/local-copy.mjs";
import { compose } from "../../lib/markets.mjs";
export function getStaticPaths() {
  return {
    paths: Object.keys(copyByLanguage).flatMap((tool) =>
      slugs.map((kind) => ({ params: { tool, kind } })),
    ),
    fallback: false,
  };
}
export function getStaticProps({ params: { tool, kind } }) {
  return { props: { lang: tool, slug: kind, t: copyByLanguage[tool] } };
}
export default function LocalTool({ lang, slug, t }) {
  const index = slugs.indexOf(slug),
    { title, intro, tip } = t.pages[index],
    url = "https://www.getcaption.ai" + pathFor(lang, slug);
  const [form, set] = useState(t.sample),
    [off, skip] = useState([]),
    [message, say] = useState("");
  function update(value) {
    set(value);
    skip([]);
    say("");
  }
  const valid =
    form.name.trim() &&
    form.features.split(/[\n;•、，,]/).some((v) => v.trim());
  const data = compose(
    form.name.trim(),
    {
      ...form,
      target: index === 0 ? form.target : "",
      keyword: form.keyword.trim(),
    },
    t.market,
  );
  const tags = data.Instagram.fields[1][1].split(" ").filter(Boolean);
  const rows =
    index === 0
      ? [data.Shopify.fields.map((row) => row[1]).join("\n\n")]
      : index === 1
        ? [data.Listing.fields[0][1], data.Etsy.fields[0][1]]
        : [tags.filter((tag) => !off.includes(tag)).join(" ")];
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      say(t.copied);
    } catch {
      say(t.manual);
    }
  }
  return (
    <>
      <Head>
        <title>{title + " | GetCaption"}</title>
        <meta name="description" content={intro} />
        <link rel="canonical" href={url} />
        <meta property="og:url" content={url} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={intro} />
      </Head>
      <header>
        <div className="top sellerTop">
          <a className="brand" href="/">
            <img alt="" src="/mark.svg" width="32" height="32" />
            GetCaption
          </a>
          <a className="dark" href="/">
            Studio ↗
          </a>
        </div>
      </header>
      <main className="sellerPage gcLocal">
        <div className="sellerIntro">
          <div className="eyebrow">
            <span />
            {t.free}
          </div>
          <h1>{title}</h1>
          <p>{intro}</p>
          <ToolLanguages lang={lang} slug={slug} />
        </div>
        <div className="sellerWork card">
          <div className="sellerForm">
            {["name", "features", index === 0 ? "target" : "keyword"].map(
              (k) => {
                const Field = k === "features" ? "textarea" : "input";
                return (
                  <label key={k}>
                    {t[k]}
                    <Field
                      rows={4}
                      maxLength={k === "features" ? 500 : 90}
                      value={form[k]}
                      onChange={(e) => update({ ...form, [k]: e.target.value })}
                    />
                  </label>
                );
              },
            )}
            <button onClick={() => update(t.sample)}>
              <RotateCcw size={15} /> {t.reset}
            </button>
          </div>
          <section className="sellerResult">
            <h2>{t.result}</h2>
            {valid && index === 2 && (
              <div className="tagSet">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    aria-pressed={!off.includes(tag)}
                    onClick={() => {
                      say("");
                      skip(
                        off.includes(tag)
                          ? off.filter((x) => x !== tag)
                          : [...off, tag],
                      );
                    }}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
            {valid ? (
              rows.map((value, i) => (
                <div className="sellerLine" key={i}>
                  <div className="row between">
                    <strong>
                      {index === 2
                        ? tags.length - off.length
                        : Array.from(value).length}
                    </strong>
                    <button disabled={!value} onClick={() => copy(value)}>
                      {t.copy} <Copy size={14} />
                    </button>
                  </div>
                  <p>{value || (tags.length ? "—" : tip)}</p>
                </div>
              ))
            ) : (
              <p>{t.empty}</p>
            )}
            <small role="status">{message}</small>
          </section>
        </div>
        <section className="sellerTips">
          <div>
            <h2>{t.tip}</h2>
            <p>{tip}</p>
          </div>
          <div>
            <strong>{t.more}</strong>
            {slugs.map(
              (s, i) =>
                i !== index && (
                  <p key={s}>
                    <a href={pathFor(lang, s)}>{t.pages[i].title} ↗</a>
                  </p>
                ),
            )}
          </div>
        </section>
        <footer>
          <span>© GetCaption</span>
          <a href="/#pricing">Pricing</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </footer>
      </main>
    </>
  );
}
