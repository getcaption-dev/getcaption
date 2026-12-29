import { tiers, money, packs, checkoutAvailable } from "../lib/plans.mjs";
import { useState, useEffect } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { saveCsv as save, toCsv, parseCatalog } from "../lib/csv.mjs";
import { draft, examples } from "../lib/studio.mjs";
import { categories, tones } from "../lib/options.mjs";
export default function Plans({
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
    setRows([]);
    if (!file) return;
    try {
      if (file.size > 3000000) throw Error("Choose a file below 3 MB.");
      const values = parseCatalog(await file.text(), pro ? tier.rows : 1000);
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
                <li>{t.rows} products per CSV</li>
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
