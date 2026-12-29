import Head from "next/head";
export const slugs = [
  "product-description-generator",
  "product-title-generator",
  "hashtag-generator",
];
const languages = {
  en: "English",
  ko: "한국어",
  ja: "日本語",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
};
export const pathFor = (lang, slug) =>
  (lang === "en" ? "" : "/" + lang) + "/" + slug;
export default function ToolLanguages({
  lang = "en",
  slug = slugs[0],
  home = false,
}) {
  if (!slugs.includes(slug)) return null;
  return (
    <>
      {!home && (
        <Head>
          {[...Object.keys(languages), "x-default"].map((code) => (
            <link
              key={code}
              rel="alternate"
              hrefLang={code}
              href={
                "https://www.getcaption.ai" +
                pathFor(code === "x-default" ? "en" : code, slug)
              }
            />
          ))}
        </Head>
      )}
      <nav className="gcLanguages" aria-label="Languages">
        {Object.entries(languages).map(([code, label]) => (
          <a
            key={code}
            lang={code}
            hrefLang={code}
            aria-current={!home && lang === code ? "page" : undefined}
            href={pathFor(code, slug)}
          >
            {label}
          </a>
        ))}
      </nav>
    </>
  );
}
