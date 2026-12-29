import { freeMarkets, freeChannels } from "../lib/plans.mjs";
import { useState, useRef, useEffect } from "react";
import {
  Globe2,
  ArrowRight,
  Copy,
  Download,
  Languages,
  Store,
  ShoppingBag,
  Tag,
  Camera,
  Clapperboard,
  Search,
  Check,
} from "lucide-react";
import {
  markets,
  lang,
  sampleFor,
  compose,
  deviceTranslation,
  campaignCsv,
  checkTranslation,
  channels,
} from "../lib/markets.mjs";
import { saveCsv } from "../lib/csv.mjs";
import { examples } from "../lib/studio.mjs";
import { validProduct, categories } from "../lib/options.mjs";
import css from "./Markets.module.css";

const icons = [Store, ShoppingBag, Tag, Camera, Clapperboard, Search];
const blank = { features: "", target: "", keyword: "" };
function initialCode(p) {
  const detected = Object.keys(lang).find((k) => lang[k] === p.language);
  return /[가-힣]/.test(p.features)
    ? "ko"
    : /[ぁ-ゟァ-ヿ]/.test(p.features)
      ? "ja"
      : detected || "en";
}
export default function Markets({
  onPlans,
  product,
  ai,
  session,
  tier,
  request,
  login,
}) {
  const [p, setP] = useState(() =>
    product.name || product.features || product.target
      ? { ...product, category: product.category || "Other" }
      : examples[1],
  );
  const [from, setFrom] = useState(() => initialCode(p));
  const [market, setMarket] = useState(() => (from === "en" ? "KR" : "US"));
  const [country, to, , , , store] = markets[market];
  const [manual, setManual] = useState(null);
  const [method, setMethod] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [bundle, setBundle] = useState(null);
  const [single, setSingle] = useState("Instagram");
  const preview = !tier.multi && !freeMarkets.includes(market);
  const [enabled, setEnabled] = useState(channels);
  const [availability, availabilitySet] = useState("unavailable");
  const timer = useRef();
  const abort = useRef();
  const sample = from === "en" && sampleFor(p, to);
  const same = from === to;
  const local =
    manual ||
    (same
      ? {
          features: p.features,
          target: p.target,
          keyword: to === "en" ? p.category : "",
        }
      : sample || blank);
  const hasTarget = !!p.target.trim();
  const valid = validProduct(p);
  const ready =
    (!preview || !!sample) &&
    valid &&
    !!local.features.trim() &&
    (!hasTarget || !!local.target.trim());
  const blocks = compose(p.name, local, market);
  if (bundle && tier.multi) {
    blocks.Listing.fields.push(["Description", bundle.story]);
    blocks.Shopify.fields[0][1] = bundle.heading;
    blocks.Etsy.fields.push(["Description", bundle.listing]);
    blocks.Instagram.fields[0][1] = bundle.caption;
    blocks.TikTok.fields[1][1] = bundle.script;
    blocks.SEO.fields[1][1] = bundle.meta;
  }
  const active = preview
    ? channels
    : !tier.multi
      ? [single]
      : channels.filter((k) => enabled.includes(k));
  const premium = !["ko", "en"].includes(to) && !tier.voices;
  const supported =
    availability === "available" ||
    availability === "downloadable" ||
    availability === "downloading";
  useEffect(() => {
    let active = true;
    availabilitySet("unavailable");
    if (from !== to && window.Translator?.availability)
      window.Translator.availability({
        sourceLanguage: from,
        targetLanguage: to,
      })
        .then((state) => {
          if (active) availabilitySet(state);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [from, to]);
  useEffect(
    () => () => {
      abort.current?.abort();
      clearTimeout(timer.current);
    },
    [],
  );
  function reset() {
    setBundle(null);
    setManual(null);
    setError("");
    setMethod("");
    setCopied("");
  }
  function changeSource(k, v) {
    reset();
    setP({ ...p, [k]: v });
  }
  function changeLocal(k, v) {
    setBundle(null);
    setManual({ ...local, [k]: v });
    setMethod("Edited");
    setError("");
    setCopied("");
  }
  async function translate(kind) {
    if (preview || !valid || pending) return;
    if (kind !== "Device" && !session) return login();
    const controller = new AbortController();
    abort.current = controller;
    setPending(kind);
    setError("");
    try {
      const { name, features, target, tone, category } = p;
      const result =
        kind !== "Device"
          ? await request(kind === "Bundle" ? "bundle" : "translate", {
              from,
              market,
              product: {
                name,
                features,
                target,
                tone,
                category,
                language: lang[to],
              },
            })
          : await deviceTranslation(
              p,
              from,
              to,
              window.Translator,
              controller.signal,
            );
      if (!controller.signal.aborted) {
        setManual(checkTranslation(p, result));
        setBundle(result.copy || null);
        if (result.copy) setEnabled(channels);
        setMethod(kind + " translation");
        setCopied("");
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          kind !== "Device"
            ? e.message
            : "Could not verify the device translation. Review numbers and units or enter your own translation.",
        );
    } finally {
      if (!controller.signal.aborted) setPending("");
    }
  }
  async function copy(key, value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(""), 1700);
    } catch {
      setError("Allow clipboard access or select the text to copy it.");
    }
  }
  const mode =
    method ||
    (same
      ? "Original language"
      : sample
        ? "Example translation"
        : "Manual translation");
  return (
    <div className={css.studio}>
      <div className={css.banner}>
        <div>
          <b>
            <Globe2 /> MARKET STUDIO
          </b>
          <h3>One brief, six channels.</h3>
          <p>Adapt your product for local shoppers.</p>
        </div>
        <svg className={css.globe} viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="90" fill="#ff6c36" />
          {[25, 55, 78, 90].map((r) => (
            <ellipse key={r} cx="100" cy="100" rx={r} ry="90" />
          ))}
          {[-70, -40, 0, 40, 70].map((y) => (
            <path
              key={y}
              d={
                "M" +
                (100 - Math.sqrt(8100 - y * y)) +
                " " +
                (100 + y) +
                "h" +
                2 * Math.sqrt(8100 - y * y)
              }
            />
          ))}
          <path d="M100 10V190" />
          <circle cx="155" cy="100" r="8" fill="white" />
        </svg>
      </div>
      <fieldset disabled={!!pending} className={css.setup}>
        <div className={css.samples}>
          <small>Try a brief</small>
          {examples.map((x) => (
            <button
              key={x.name}
              onClick={() => {
                reset();
                setP(x);
                setFrom("en");
              }}
            >
              {x.name}
            </button>
          ))}
          <button
            onClick={() => {
              reset();
              setP({
                ...examples[1],
                category: "Other",
                name: "",
                features: "",
                target: "",
              });
            }}
          >
            Clear brief
          </button>
        </div>
        <div className={css.pickers}>
          <label>
            Source language
            <select
              value={from}
              onChange={(e) => {
                reset();
                setFrom(e.target.value);
              }}
            >
              {Object.entries(lang).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <ArrowRight />
          <label>
            Sell in
            <select
              value={market}
              onChange={(e) => {
                reset();
                setMarket(e.target.value);
              }}
            >
              {Object.entries(markets).map(([k, [c, l]]) => (
                <option key={k} value={k}>
                  {c} · {lang[l]}
                  {!tier.multi && !freeMarkets.includes(k)
                    ? " · Pro preview"
                    : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={css.compare}>
          <div>
            <label>
              Product name
              <input
                maxLength={60}
                value={p.name}
                onChange={(e) => changeSource("name", e.target.value)}
              />
            </label>
            <label>
              Original features
              <textarea
                rows="3"
                maxLength={400}
                value={p.features}
                onChange={(e) => changeSource("features", e.target.value)}
              />
            </label>
            <label>
              Original audience
              <input
                maxLength={60}
                value={p.target}
                onChange={(e) => changeSource("target", e.target.value)}
              />
            </label>
            <label>
              Product category
              <select
                value={p.category}
                onChange={(e) => changeSource("category", e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <div lang={to}>
            <label>
              Local keyword
              <input
                readOnly={preview}
                value={local.keyword}
                maxLength={60}
                placeholder="Product type"
                onChange={(e) => changeLocal("keyword", e.target.value)}
              />
            </label>
            <label>
              Local features
              <textarea
                rows="3"
                maxLength={800}
                readOnly={preview}
                value={local.features}
                placeholder="Translate or enter local copy"
                onChange={(e) => changeLocal("features", e.target.value)}
              />
            </label>
            <label>
              Local audience
              <input
                maxLength={160}
                readOnly={preview}
                value={local.target}
                onChange={(e) => changeLocal("target", e.target.value)}
              />
            </label>
            <small>
              Brand and product names stay in the original spelling. Review all
              measurements before publishing.
            </small>
          </div>
        </div>
        <div className={css.controls}>
          <span>{preview ? "Pro preview · Select a sample brief" : mode}</span>
          {ai && tier.multi && (
            <button
              className="dark"
              disabled={!valid}
              onClick={() => translate("Bundle")}
            >
              AI campaign · 6 channels · 5 credits
            </button>
          )}
          {!tier.multi && (
            <button onClick={onPlans}>
              View Pro · All markets and channels
            </button>
          )}
          {manual && <button onClick={reset}>Reset translation</button>}
          {!preview && !same && supported && (
            <button
              className="dark"
              disabled={!valid}
              onClick={() => translate("Device")}
            >
              <Languages />
              {availability === "available"
                ? "Translate on device"
                : "Download language pack & translate"}
            </button>
          )}
          {!preview && !same && ai && (
            <button
              className="dark"
              disabled={!valid || (!!session && premium)}
              onClick={() => translate("AI")}
            >
              {!session
                ? "Sign in for AI"
                : premium
                  ? "AI · Pro required"
                  : "Localize with AI · 2 credits"}
            </button>
          )}
        </div>
        <small>
          {!valid
            ? "Add a name and features."
            : pending
              ? "Translating…"
              : !same && !sample && !supported && !ai
                ? "Device translation unavailable. Enter local wording on the right or below."
                : "Changing the brief or market resets local edits."}{" "}
          {ai && (!same || tier.multi) ? "AI sends your brief to OpenAI. " : ""}{" "}
          Changes here are temporary. Export before closing.
        </small>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className={css.head}>
        <h3>
          {country}{" "}
          <span>
            {" "}
            / {active.length} {active.length === 1 ? "channel" : "channels"}
          </span>
        </h3>
        <button
          className="dark"
          disabled={preview || !active.length || !ready || !!pending}
          onClick={() =>
            saveCsv(
              campaignCsv(
                market,
                p.name,
                active.map((k) => blocks[k]),
              ),
              "getcaption-" + market + ".csv",
            )
          }
        >
          <Download /> Export CSV
        </button>
      </div>
      <div className={css.chips}>
        {channels.map((k, i) => {
          const Icon = icons[i];
          const on = active.includes(k);
          return (
            <button
              key={k}
              disabled={preview || (!tier.multi && !freeChannels.includes(k))}
              aria-pressed={on}
              onClick={() =>
                !tier.multi
                  ? setSingle(k)
                  : setEnabled(
                      on ? enabled.filter((x) => x !== k) : [...enabled, k],
                    )
              }
            >
              <Icon />
              {k === "Listing" ? store : blocks[k].name}
              {on && <Check />}
            </button>
          );
        })}
      </div>
      {!ready || !active.length ? (
        <p role="status">
          {preview
            ? "Select a sample above or choose Pro for your own products."
            : !active.length
              ? "Choose at least one channel."
              : "Complete the product and its local wording to see your drafts."}
        </p>
      ) : (
        <div className={css.grid}>
          {active.map((k) => {
            const { name, fields } = blocks[k];
            return (
              <section key={k}>
                <h4>
                  {name}
                  <button
                    disabled={preview}
                    aria-label={"Copy " + name}
                    onClick={() =>
                      copy(k, fields.map(([, v]) => v).join("\n\n"))
                    }
                  >
                    {copied === k ? <Check /> : <Copy />}
                    {copied === k ? "Copied" : "Copy"}
                  </button>
                </h4>
                {fields.map(([label, value]) => (
                  <div key={label}>
                    <small>
                      {label} · {Array.from(value).length}
                    </small>
                    <div lang={to} className={css.value}>
                      {value}
                    </div>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      )}
      <small>
        Drafts only. Check listing eligibility, wording and platform rules
        before posting. Keywords and hashtags come from your brief, not search
        volume.
      </small>
    </div>
  );
}
