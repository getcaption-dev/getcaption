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
export default function Plans({ store, session, login }) {
  const [pro, setPro] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState([]);
  async function access() {
    try {
      const r = await fetch("/api/billing/access");
      if (!r.ok) throw Error();
      const ok = (await r.json()).pro;
      setPro(ok);
      setMessage(
        ok
          ? "Your catalog tools are ready."
          : "No upgrade found yet. After payment, check again shortly.",
      );
    } catch {
      setMessage("Unable to verify your purchase. Please retry.");
    }
  }
  useEffect(() => {
    if (store && session) access();
  }, [store, session]);
  async function run() {
    if (!session) return login();
    setBusy(true);
    try {
      const res = await fetch("/api/billing/" + (pro ? "batch" : "checkout"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pro ? rows : {}),
      });
      if (res.status === 409) return await access();
      if (!res.ok) throw Error();
      const d = await res.json();
      if (!pro) location.assign(d.url);
      else {
        save(toCsv(rows, d.data), "getcaption-catalog.csv");
        setMessage(rows.length + " products exported.");
      }
    } catch {
      setMessage(
        "Could not complete this step. Check your account or contact support.",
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
      if (file.size > 240000) throw Error("Choose a file below 240 KB.");
      const values = parseCatalog(await file.text());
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
      <h3>Studio · Free</h3>
      <p>
        Create and edit one product at a time, save in this browser and export
        text.
      </p>
      <h3>
        <FileSpreadsheet /> Catalog Pro · $19 USD once
      </h3>
      <p>
        Turn up to 100 products per CSV into nine copy fields each. Uses Basic
        templates, not AI credits. No subscription. Taxes may apply.
      </p>
      <button onClick={() => save(toCsv(), "getcaption-sample.csv")}>
        <Download />
        Download CSV template
      </button>
      {!pro && (
        <p>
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
        </p>
      )}
      {!pro && (
        <div className="trial">
          <label>
            Try your own CSV · 3 rows free
            <input type="file" accept=".csv" onChange={importFile} />
          </label>
          <small>Use the template above. Preview stays on this device.</small>
          {rows.length > 0 && (
            <button
              className="dark"
              onClick={() => {
                const sample = rows.slice(0, 3);
                save(toCsv(sample, sample.map(draft)), "getcaption-trial.csv");
              }}
            >
              Export first {Math.min(rows.length, 3)}{" "}
              {rows.length === 1 ? "product" : "products"}
            </button>
          )}
        </div>
      )}
      <p role="status">{message}</p>
      {pro && (
        <>
          <p>
            Categories — {categories.join(", ")}.<br />
            Tones — {tones.join(", ")}.<br />
            Languages — English, 한국어. Product rows go to the server only for
            export.
          </p>
          <input
            aria-label="Upload catalog"
            type="file"
            accept=".csv"
            onChange={importFile}
          />
        </>
      )}
      {store ? (
        <button
          className="primary"
          disabled={busy || (pro && !rows.length)}
          onClick={run}
        >
          {pro
            ? "Export catalog"
            : !session
              ? "Sign in to continue"
              : store === "test"
                ? "Open test checkout"
                : "Continue to Lemon Squeezy"}
        </button>
      ) : (
        <div className="interest">
          <a
            className="primary"
            href="mailto:getcaption.service@gmail.com?subject=Catalog%20Pro%20purchase%20inquiry&amp;body=I%27m%20interested%20in%20Catalog%20Pro%20at%20%2419%20USD.%20Please%20let%20me%20know%20when%20I%20can%20buy%20it.%0A%0AMy%20catalog%20size%3A%20"
          >
            Ask about Catalog Pro · $19
          </a>
          <small>
            Checkout is not open yet. Opens your email app. Send your inquiry to
            getcaption.service@gmail.com. No payment required.
          </small>
        </div>
      )}
      {store && session && !pro && (
        <button onClick={access}>Refresh purchase status</button>
      )}
      {store === "test" && <p>Test store · No live purchases</p>}
      <a href="/terms">Terms & refunds</a>
    </>
  );
}
