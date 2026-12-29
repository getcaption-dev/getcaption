import {
  tiers,
  money,
  packs,
  checkoutAvailable,
  freeChannels,
  languages,
} from "../lib/plans.mjs";
import { useState, useRef } from "react";
import {
  Download,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  saveCsv as save,
  toCsv,
  parseCatalog,
  channelRow,
  channelCsv,
} from "../lib/csv.mjs";
import { channels } from "../lib/markets.mjs";
import { draft, examples } from "../lib/studio.mjs";
import { categories, tones } from "../lib/options.mjs";
export default function Plans({
  catalogFirst,
  checkoutEnabled,
  store,
  session,
  login,
  ai,
  account,
  refresh,
  checkingPurchase,
}) {
  const [annual, setAnnual] = useState(false);
  const plans = useRef(null);
  const importer = useRef(null);
  const moveTo = (ref) => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "start" });
  };
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState(null);
  const [format, setFormat] = useState(catalogFirst ? "Instagram" : "");
  const [index, setIndex] = useState(0);
  const plan = account?.plan || "free",
    pro = plan !== "free";
  const available = checkoutAvailable(store, ai, checkoutEnabled);
  const tier = tiers[plan];
  const rows = upload?.plan === plan ? upload.rows : [];
  const channel = pro || freeChannels.includes(format) ? format : "";
  const needsChannel = rows.some(
    (row) => !["English", "한국어"].includes(row.language),
  );
  const count = Math.min(rows.length, tier.rows);
  const preview =
    channel && count ? channelRow(rows[index], channel, plan) : null;
  const ask = (title) =>
    "mailto:getcaption.service@gmail.com?subject=" +
    encodeURIComponent("GetCaption inquiry — " + title) +
    "&body=" +
    encodeURIComponent(
      "Please let me know when " + title + " is available. My catalog size: ",
    );
  async function run(action, sku) {
    if (!session) return login();
    setBusy(true);
    try {
      const r = await fetch("/api/billing/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "batch" ? (channel ? { rows, channel } : rows) : { sku },
        ),
      });
      if (r.status === 409) {
        await refresh();
        return setMessage(
          "You already have a subscription. Open billing to manage it.",
        );
      }
      if (!r.ok) throw Error();
      if (action === "batch" && channel) {
        if (!r.headers.get("content-type")?.startsWith("text/csv"))
          throw Error();
        save(
          "\ufeff" + (await r.text()),
          "getcaption-" + channel.toLowerCase() + ".csv",
        );
        return setMessage(
          rows.length + " products exported for " + channel + ".",
        );
      }
      const data = await r.json();
      if (action === "batch") {
        save(toCsv(rows, data.data), "getcaption-catalog.csv");
        setMessage(rows.length + " products exported.");
      } else {
        if (action === "checkout") {
          try {
            const expected = packs[sku]
              ? { credits: account.credits + packs[sku].units }
              : { plan: sku.split("_")[0] };
            sessionStorage.setItem("gc.pending", JSON.stringify(expected));
          } catch {}
        }
        location.assign(data.url);
      }
    } catch {
      setMessage(
        "Could not complete this step. Please try again or contact support.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function importFile(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setUpload(null);
    setIndex(0);
    setMessage("");
    setBusy(true);
    try {
      if (file.size > 3000000) throw Error("Choose a file below 3 MB.");
      const values = parseCatalog(
        await file.text(),
        pro ? tier.rows : 1000,
        pro,
      );
      if (
        !channel &&
        values.some((row) => !["English", "한국어"].includes(row.language))
      )
        setFormat("Listing");
      setUpload({ plan, rows: values });
      setMessage(
        values.length +
          " products ready, starting with " +
          values[0].name +
          ".",
      );
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }

  const catalog = (
    <>
      <details open className="catalogTools" ref={importer} tabIndex={-1}>
        <summary>Catalog tools · Channel exports</summary>
        <p>
          Write each row in its target language. Channel templates preserve your
          product facts without translating them or using AI credits.
        </p>
        <div className="row actions">
          <button
            disabled={busy}
            onClick={() => {
              setUpload({ plan, rows: examples });
              setIndex(0);
              if (!channel) setFormat("Instagram");
              setMessage("");
            }}
          >
            <FileSpreadsheet /> Try sample products
          </button>
          <button onClick={() => save(toCsv(), "getcaption-sample.csv")}>
            <Download />
            Download CSV template
          </button>
          <button
            onClick={() =>
              save(
                channel
                  ? channelCsv(examples, channel, plan)
                  : toCsv(examples, examples.map(draft)),
                channel
                  ? "getcaption-" + channel.toLowerCase() + "-sample.csv"
                  : "getcaption-preview.csv",
              )
            }
          >
            <FileSpreadsheet />
            See sample output
          </button>
        </div>
        <div className="trial">
          <label>
            Export format
            <select
              value={channel}
              disabled={busy}
              onChange={(e) => {
                setFormat(e.target.value);
                setMessage("");
              }}
            >
              <option value="" disabled={needsChannel}>
                Basic copy kit · English & Korean
              </option>
              {channels.map((c) => (
                <option
                  key={c}
                  value={c}
                  disabled={!pro && !freeChannels.includes(c)}
                >
                  {c === "Listing" ? "Marketplace listing" : c}
                  {!pro && !freeChannels.includes(c) ? " · Pro" : ""}
                </option>
              ))}
            </select>
          </label>
          <small>
            CSV language values · {languages.slice(0, pro ? 6 : 2).join(", ")}.{" "}
            {channel === "Listing" &&
              "English → Amazon US · 한국어 → Naver Smart Store" +
                (pro
                  ? " · 日本語 → Rakuten · European languages → local Amazon"
                  : "")}
          </small>
          <label>
            {pro
              ? "Export up to " + tier.rows + " products"
              : "Try your own CSV · 3 rows free"}
            <input
              type="file"
              accept=".csv"
              disabled={busy}
              onChange={importFile}
            />
          </label>
          <small>
            {pro
              ? "Rows go to the server for export only."
              : "The preview stays on your device."}
          </small>
          {preview && (
            <div className="channelPreview">
              <section className="catalogNav">
                <span>
                  {preview[2][1]} · {preview[1][1]}
                </span>
                <button
                  aria-label="Previous product"
                  disabled={!index}
                  onClick={() => setIndex(index - 1)}
                >
                  <ChevronLeft />
                </button>
                <strong aria-live="polite">
                  {index + 1} / {count}
                </strong>
                <button
                  aria-label="Next product"
                  disabled={index + 1 >= count}
                  onClick={() => setIndex(index + 1)}
                >
                  <ChevronRight />
                </button>
              </section>
              <strong>{rows[index].name}</strong>
              <small>
                {count} of {rows.length} products selected
              </small>
              {preview.slice(3).map(([key, value]) => (
                <div key={key}>
                  <b>{key}</b>
                  {value || "—"}
                </div>
              ))}
            </div>
          )}
          {rows.length > 0 && (
            <button
              className="clearCatalog"
              disabled={busy}
              onClick={() => {
                setUpload(null);
                setIndex(0);
                setMessage("");
              }}
            >
              Clear catalog
            </button>
          )}
          {!!rows.length &&
            (pro ? (
              <button
                className="dark"
                disabled={busy}
                onClick={() => run("batch")}
              >
                Export catalog
              </button>
            ) : (
              <button
                className="dark"
                onClick={() => {
                  const sample = rows.slice(0, 3);
                  save(
                    channel
                      ? channelCsv(sample, channel, plan)
                      : toCsv(sample, sample.map(draft)),
                    channel
                      ? "getcaption-" + channel.toLowerCase() + "-trial.csv"
                      : "getcaption-trial.csv",
                  );
                }}
              >
                Export first {Math.min(3, rows.length)} products
              </button>
            ))}
        </div>
        {!pro && (
          <div className="catalogCompare">
            <div>
              <strong>
                {rows.length > count
                  ? "Need all " + rows.length + " products?"
                  : "Selling on more channels?"}
              </strong>
              <p>
                {rows.length > tiers.pro.rows
                  ? "Business handles up to 1,000 products per file."
                  : "Pro handles up to 200 products per file."}{" "}
                Export for Shopify, Etsy, TikTok and search.
              </p>
            </div>
            <button onClick={() => moveTo(plans)}>
              Compare plans <ChevronRight />
            </button>
          </div>
        )}
        <small>
          Categories — {categories.join(", ")}. Tones — {tones.join(", ")}.
        </small>
      </details>
      <p role="status">{message}</p>
    </>
  );
  return (
    <>
      {catalogFirst && catalog}
      <div className="priceTop" ref={plans} tabIndex={-1}>
        <div>
          <strong role="status">
            {checkingPurchase
              ? "Checking your purchase…"
              : session && store && !account
                ? "Checking your plan…"
                : tier.name + " plan"}
          </strong>
          {account && (
            <p>
              {account.remaining} included AI credits left · {account.credits}{" "}
              extra credits
            </p>
          )}
        </div>
        <div className="switch">
          {["Monthly", "Annual −20%"].map((s, i) => (
            <button
              key={s}
              aria-pressed={annual === !!i}
              onClick={() => setAnnual(!!i)}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {!available && (
        <p className="inactive">
          Checkout is not open yet. {ai ? "" : "AI is offline. "}Email inquiries
          are free. No payment is taken.
        </p>
      )}
      {store === "test" && (
        <p className="inactive">Test store · No real payments</p>
      )}
      <div className="prices">
        {Object.entries(tiers).map(([id, t]) => {
          const sku = id + (annual ? "_year" : "_month"),
            amount = annual ? t.annual : t.monthly;
          const label =
            t.name +
            " " +
            money(amount) +
            (annual ? " per year" : " per month");
          return (
            <section className={"tier " + id} key={id}>
              <h3>
                {t.name}
                {id === "pro" && <small> · Recommended</small>}
              </h3>
              <strong>{amount ? money(amount) : "$0"}</strong>{" "}
              {amount > 0 && <small>/{annual ? "year" : "mo"}</small>}
              <p>
                {!amount
                  ? "No card needed"
                  : annual
                    ? money(Math.round(amount / 12)) + "/mo equivalent"
                    : "Billed monthly"}
              </p>
              <ul>
                <li>
                  {t.limit.toLocaleString("en-US")} AI credits /{" "}
                  {amount ? "month" : "day"}
                </li>
                <li>
                  {t.rows} products per CSV · {amount ? 6 : 2} channel formats
                </li>
                <li>
                  {amount ? t.voices + " brand voices" : "Basic templates"}
                </li>
                <li>
                  {amount
                    ? "6 markets · 6 channels"
                    : "US & Korea · Listing or Instagram"}
                </li>
                <li>
                  {amount
                    ? "Advanced AI · Ad-free"
                    : "1 AI translation per day"}
                </li>
              </ul>
              {plan === id &&
              !checkingPurchase &&
              !(session && store && !account) ? (
                <span className="selectedPlan">Current plan</span>
              ) : !amount ? (
                <small>Free for everyone</small>
              ) : account?.manage ? (
                <small>Manage in billing</small>
              ) : available ? (
                <button
                  className="dark"
                  disabled={busy || checkingPurchase || (!!session && !account)}
                  onClick={() => run("checkout", sku)}
                >
                  {session ? "Choose " + t.name : "Sign in to choose"}
                </button>
              ) : (
                <a className="dark" href={ask(label)}>
                  Ask about {t.name}
                </a>
              )}
            </section>
          );
        })}
      </div>
      <p>
        One generation or rewrite costs 1 credit. AI localization costs 2. A
        six-channel AI campaign costs 5 on Pro or Business. Templates are free.
      </p>
      <h3>Extra credits</h3>
      <small>
        One-time purchases carry over and cover any shortfall. Plan restrictions
        still apply.
      </small>
      <div
        className="pack"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(min(150px,100%),1fr))",
          gap: 12,
        }}
      >
        {Object.entries(packs).map(([sku, { units, price }]) => (
          <div key={sku}>
            <strong>
              {units} credits · {money(price)}
            </strong>
            {available ? (
              <button
                className="dark"
                disabled={busy || checkingPurchase || (!!session && !account)}
                onClick={() => run("checkout", sku)}
              >
                Buy {units} credits
              </button>
            ) : (
              <a href={ask(units + " credits for " + money(price))}>
                Ask about {units} credits
              </a>
            )}
          </div>
        ))}
      </div>
      {account?.manage && (
        <>
          {!pro && (
            <p role="status">
              Polar still lists a subscription. Paid features are unavailable.
              Check billing before subscribing again. If you received a refund,
              contact support to close the subscription early.
            </p>
          )}
          <button
            className="dark"
            disabled={busy}
            onClick={() => run("portal")}
          >
            Manage or cancel subscription
          </button>
          <p>
            {account.state}
            {account.until
              ? " · Current period ends " +
                new Date(account.until).toLocaleDateString("en-US")
              : ""}
          </p>
        </>
      )}
      {store && session && (
        <button
          onClick={async () =>
            setMessage(
              (await refresh())
                ? "Updated billing status."
                : "Unable to refresh billing status.",
            )
          }
        >
          Refresh purchases
        </button>
      )}
      <p>
        USD before taxes. Subscriptions renew automatically. Cancel through
        billing. AI allowances reset at midnight in Korea, daily on Free and on
        the first of each month on paid plans. Rewrites use credits. Failed
        requests still count toward shared capacity and free attempt limits.
      </p>
      {catalogFirst && (
        <button
          className="backCatalog"
          onClick={() => {
            importer.current.open = true;
            moveTo(importer);
          }}
        >
          <ChevronLeft />
          Back to catalog
        </button>
      )}
      {!catalogFirst && catalog}
      <a href="/terms">Terms & refunds</a> ·{" "}
      <a href="mailto:getcaption.service@gmail.com">Contact support</a>
    </>
  );
}
