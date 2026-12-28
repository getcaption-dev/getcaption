import { tiers, money, products, checkoutAvailable } from "../lib/plans.mjs";
import { useState, useEffect } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { toCsv, parseCatalog } from "../lib/csv.mjs";
import { draft, examples } from "../lib/studio.mjs";
import { categories, tones } from "../lib/options.mjs";
function save(csv, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export default function Plans({
  checkoutEnabled,
  store,
  session,
  login,
  ai,
  account,
  refresh,
}) {
  const [annual, setAnnual] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState([]);
  const plan = account?.plan || "free",
    pro = plan !== "free";
  const available = checkoutAvailable(store, ai, checkoutEnabled);
  const tier = tiers[plan];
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
        body: JSON.stringify(action === "batch" ? rows : { sku }),
      });
      if (r.status === 409) {
        await refresh();
        return setMessage(
          "You already have a subscription. Open billing to manage it.",
        );
      }
      if (!r.ok) throw Error();
      const data = await r.json();
      if (action === "batch") {
        save(toCsv(rows, data.data), "getcaption-catalog.csv");
        setMessage(rows.length + " products exported.");
      } else location.assign(data.url);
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
    setRows([]);
    if (!file) return;
    try {
      if (file.size > 1200000) throw Error("Choose a file below 1.2 MB.");
      const values = parseCatalog(await file.text(), pro ? tier.rows : 500);
      setRows(values);
      setMessage(
        values.length +
          " products ready, starting with " +
          values[0].name +
          ".",
      );
    } catch (e) {
      setMessage(e.message);
    }
  }

  return (
    <>
      <div className="priceTop">
        <div>
          <strong>{tier.name} plan</strong>
          {account && (
            <p>
              {account.remaining} included AI actions left · {account.credits}{" "}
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
              <h3>{t.name}</h3>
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
                  {t.limit.toLocaleString("en-US")} AI actions /{" "}
                  {amount ? "month" : "day"}
                </li>
                <li>{t.rows} products per CSV</li>
                <li>
                  {amount ? t.voices + " brand voices" : "Basic templates"}
                </li>
                <li>{amount ? "6 AI languages" : "English & Korean"}</li>
                <li>{amount ? "Advanced AI · Ad-free" : "Standard AI"}</li>
              </ul>
              {plan === id ? (
                <span className="selectedPlan">Current plan</span>
              ) : !amount ? (
                <small>Free for everyone</small>
              ) : account?.manage ? (
                <small>Manage in billing</small>
              ) : available ? (
                <button
                  className="dark"
                  disabled={busy}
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
      <div className="pack">
        <div>
          <strong>100 extra AI credits · $4.99</strong>
          <small>One-time purchase. Used after your included actions.</small>
        </div>
        {available ? (
          <button
            className="dark"
            disabled={busy}
            onClick={() => run("checkout", "credits")}
          >
            Buy credits
          </button>
        ) : (
          <a href={ask("100 credits for " + money(products.credits))}>
            Ask about credits →
          </a>
        )}
      </div>
      {account?.manage && (
        <>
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
        the first of each month on paid plans. Rewrites and provider failures
        count. Shared capacity limits apply.
      </p>
      <details open>
        <summary>Catalog tools · Basic templates</summary>
        <p>
          Use the CSV template with English or Korean product facts. CSV exports
          use templates and cost no AI credits.
        </p>
        <div className="row actions">
          <button onClick={() => save(toCsv(), "getcaption-sample.csv")}>
            <Download />
            Download CSV template
          </button>
          <button
            onClick={() =>
              save(
                toCsv(examples, examples.map(draft)),
                "getcaption-preview.csv",
              )
            }
          >
            <FileSpreadsheet />
            See sample output
          </button>
        </div>
        <div className="trial">
          <label>
            {pro
              ? "Export up to " + tier.rows + " products"
              : "Try your own CSV · 3 rows free"}
            <input type="file" accept=".csv" onChange={importFile} />
          </label>
          <small>
            {pro
              ? "Rows go to the server for export only."
              : "The preview stays on your device."}
          </small>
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
                    toCsv(sample, sample.map(draft)),
                    "getcaption-trial.csv",
                  );
                }}
              >
                Export first {Math.min(3, rows.length)} products
              </button>
            ))}
        </div>
        <small>
          Categories — {categories.join(", ")}. Tones — {tones.join(", ")}.
        </small>
      </details>
      <p role="status">{message}</p>
      <a href="/terms">Terms & refunds</a> ·{" "}
      <a href="mailto:getcaption.service@gmail.com">Contact support</a>
    </>
  );
}
