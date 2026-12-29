import Library from "../components/Library";
import ToolLinks from "../components/ToolLinks";
import Markets from "../components/Markets";
import { tiers, languages } from "../lib/plans.mjs";
import Voices from "../components/Voices";
import PhotoBrief, { PhotoDemo } from "../components/PhotoBrief";
import PageDesigner from "../components/PageDesigner";
import PhotoStudio from "../components/PhotoStudio";
import Plans from "../components/Plans";
import Head from "next/head";
import { useState, useEffect, useRef } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import {
  ArrowUpRight,
  Camera,
  ArrowRight,
  BookOpen,
  Box,
  ChevronDown,
  Copy,
  Download,
  Folder,
  Info,
  LayoutGrid,
  Package,
  RefreshCw,
  Save,
  Sparkles,
  Undo2,
  X,
  LoaderCircle,
  PenLine,
  Globe2,
  FileSpreadsheet,
  Megaphone,
  ShoppingBag,
  Search,
} from "lucide-react";
import {
  categories,
  tones,
  labels,
  limits,
  sections,
  validProduct,
} from "../lib/options.mjs";
import { draft, examples, download, publishText } from "../lib/studio.mjs";

const homeUrl = "https://www.getcaption.ai/";
const searchTitle = "GetCaption – AI Product Descriptions, Ad Copy & Photos";
const searchDescription =
  "Turn a product photo or a few details into product descriptions, ads and social captions. Create studio-style images for Shopify, Etsy and Instagram.";

export async function getServerSideProps({ res, query }) {
  res.setHeader("Cache-Control", "private,no-store");
  // A hosting redirect may forward the provider's query to the home page.
  // Strip it before rendering HTML or loading any subresources.
  if ("code" in query && ("state" in query || "iss" in query)) {
    res.setHeader("Referrer-Policy", "no-referrer");
    // Netlify can reattach the query to HTTP redirects. Navigate from a
    // static, resource-free page instead. Never echo the incoming URL.
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("X-Robots-Tag", "noindex");
    res.end(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url=/"><title>GetCaption</title></head><body><a href="/" rel="noreferrer">Continue to GetCaption</a></body></html>',
    );
    return { props: {} };
  }
  const { configured, checkoutEnabled } = await import("../lib/commerce.mjs");
  const { authReady } = await import("../lib/auth");
  const { ready } = await import("../lib/gate.mjs");
  const { imagesReady } = await import("../lib/image-service.mjs");
  return {
    props: {
      checkoutEnabled: checkoutEnabled(process.env),
      store:
        authReady() && configured(process.env) ? process.env.STORE_MODE : null,
      auth: authReady(),
      ai: authReady() && ready(process.env),
      images: authReady() && ready(process.env) && imagesReady(process.env),
    },
  };
}

const empty = {
  name: "",
  features: "",
  target: "",
  tone: tones[0],
  category: "",
  language: "English",
};
const groups = [
  [0, 1, 2],
  [3, 4, 5, 6],
  [7, 8],
];
const tabs = ["Ads", "Product page", "Social & SEO"];
const samples = draft(examples[0]);
const previews = [
  ["Ad", Megaphone, 1],
  ["Headline", ShoppingBag, 3],
  ["SEO", Search, 8],
];
const storage = "getcaption.shop.v1";
const validItem = (x) =>
  x &&
  ["Basic", "AI"].includes(x.source) &&
  validProduct(x.product) &&
  Array.isArray(x.fields) &&
  x.fields.length === labels.length &&
  x.fields.every((s, i) => typeof s === "string" && s.length <= limits[i]) &&
  Number.isSafeInteger(x.id);
const focusSection = (ref) =>
  requestAnimationFrame(() =>
    ref.current?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    }),
  );
export default function Studio({ auth, ai, store, checkoutEnabled, images }) {
  const { data: session } = useSession();
  const [product, setProduct] = useState(empty);
  const hasDetails = !!(
    product.name ||
    product.features ||
    product.category ||
    product.target
  );
  const [briefPhoto, setBriefPhoto] = useState(null);
  const [outputPhoto, setOutputPhoto] = useState(null);
  const [design, setDesign] = useState(false);
  function applyPhoto(details, photo) {
    setBriefPhoto(photo);
    setProduct({
      ...empty,
      language: product.language,
      tone: product.tone,
      ...details,
    });
    setError("");
    setItem(null);
    nameInput.current?.focus();
    notify("Check the details, then generate copy.");
  }
  const [teaser, setTeaser] = useState(0);
  const nameInput = useRef();
  const [item, setItem] = useState(null);
  const [saved, setSaved] = useState([]);
  const [panel, setPanel] = useState("");
  const [brief, setBrief] = useState(null);
  function localize(source) {
    setBrief(source);
    open("Localize copy");
  }
  const [useAI, setAI] = useState(false);
  const [account, setAccount] = useState(null);
  const tier = tiers[account?.plan] || tiers.free;
  const photography = {
    enabled: images,
    run: images && session && tier !== tiers.free ? request : null,
  };
  const [voice, setVoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState(0);
  const [previous, setPrevious] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const timer = useRef();
  const result = useRef();
  const editor = useRef();
  const photoPanel = useRef();
  const [studioOpen, setStudioOpen] = useState(false);
  useEffect(() => {
    function openPhotoLink() {
      if (location.hash !== "#photos") return;
      setStudioOpen(true);
      focusSection(photoPanel);
    }
    openPhotoLink();
    window.addEventListener("hashchange", openPhotoLink);
    if (location.hash === "#brief") {
      try {
        const data = JSON.parse(sessionStorage.getItem("gc.tool"));
        sessionStorage.removeItem("gc.tool");
        if (validProduct(data)) {
          setProduct(data);
          setAI(Boolean(ai));
          setItem(null);
          focusSection(editor);
        }
      } catch {}
    }
    return () => window.removeEventListener("hashchange", openPhotoLink);
  }, [ai]);
  const dialog = useRef();
  function notify(text) {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(""), 3200);
  }
  useEffect(() => {
    try {
      const back = JSON.parse(sessionStorage.getItem("gc.resume"));
      sessionStorage.removeItem("gc.resume");
      if (back && validProduct(back.product)) {
        setProduct(back.product);
        if (validItem(back.item)) {
          setItem(back.item);
          setTab(back.tab || 0);
        }
      }
    } catch {}
    if (
      new URLSearchParams(location.search).get("checkout") === "return" ||
      location.hash === "#pricing"
    )
      open("Plans");
    try {
      setSaved(
        JSON.parse(localStorage.getItem(storage) || "[]").filter(validItem),
      );
    } catch {
      notify("Unable to load saved items.");
    }
    return () => clearTimeout(timer.current);
  }, []);
  const [checkingPurchase, setCheckingPurchase] = useState(false);
  async function refresh(signal) {
    if (!session) return false;
    try {
      const r = await fetch(store ? "/api/billing/access" : "/api/checkUsage", {
        signal,
      });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (!signal?.aborted) setAccount(data);
      return data;
    } catch {
      if (!signal?.aborted) setAccount(null);
      return false;
    }
  }
  useEffect(() => {
    const ctrl = new AbortController();
    setAccount(null);
    const returning =
      store &&
      session &&
      new URLSearchParams(location.search).get("checkout") === "return";
    let expected, timerId;
    if (returning) {
      try {
        expected = JSON.parse(sessionStorage.getItem("gc.pending"));
      } catch {}
    }
    setCheckingPurchase(!!returning);
    async function update(attempt) {
      const result = await refresh(ctrl.signal);
      if (!returning || ctrl.signal.aborted) return;
      // Only the server grants access. Browser state just controls polling.
      const arrived =
        result &&
        (expected?.plan
          ? result.plan === expected.plan
          : Number.isInteger(expected?.credits) &&
            result.credits >= expected.credits);
      if (!arrived && attempt < 6) {
        timerId = setTimeout(
          () => update(attempt + 1),
          [1000, 2000, 3000, 4000, 5000, 7000][attempt],
        );
        return;
      }
      setCheckingPurchase(false);
      if (!arrived)
        notify(
          "Check your balance before paying again. Use Refresh purchases if needed.",
        );
      const url = new URL(location.href);
      url.searchParams.delete("checkout");
      history.replaceState(history.state, "", url);
      try {
        sessionStorage.removeItem("gc.pending");
      } catch {}
    }
    update(0);
    return () => {
      ctrl.abort();
      clearTimeout(timerId);
    };
  }, [ai, session, store]);
  function login() {
    try {
      sessionStorage.setItem(
        "gc.resume",
        JSON.stringify({ product, item, tab }),
      );
    } catch {}
    return signIn("google", { callbackUrl: location.origin + "/" });
  }
  function open(key) {
    setPanel(key);
    dialog.current.showModal();
    dialog.current.scrollTop = 0;
  }
  function close() {
    dialog.current.close();
  }
  function persist(list) {
    try {
      localStorage.setItem(storage, JSON.stringify(list));
      setSaved(list);
      return true;
    } catch {
      notify("Storage is full. Download a TXT copy.");
      return false;
    }
  }
  function save() {
    if (persist([item, ...saved.filter((s) => s.id !== item.id)]))
      notify("Saved to this browser.");
  }
  function setField(i, value) {
    setItem((old) => ({
      ...old,
      fields: old.fields.map((v, j) => (j === i ? value : v)),
    }));
  }
  function field(key) {
    return {
      value: product[key],
      onChange: (e) => {
        setProduct({ ...product, [key]: e.target.value });
        setError("");
      },
    };
  }
  function show(next, photo = null) {
    setOutputPhoto(photo);
    setDesign(false);
    setError("");
    setItem(next);
    setTab(0);
    setPrevious(null);
    focusSection(result);
  }
  function loadExample(p) {
    const photo = examples.indexOf(p);
    setBriefPhoto(photo);
    setProduct({ ...p });
    setAI(false);
    show(
      {
        product: { ...p },
        fields: draft(p),
        id: Date.now(),
        source: "Basic",
      },
      photo,
    );
  }
  async function request(path, body) {
    const response = await fetch("/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    await refresh();
    if (!response.ok) throw Error(data.error || "Please try again.");
    return data.captions;
  }
  async function generate(e) {
    e.preventDefault();
    if (busy) return;
    const p = {
      ...product,
      name: product.name.trim(),
      features: product.features.trim(),
      target: product.target.trim(),
    };
    if (!validProduct(p))
      return setError("Enter the product name, category and features.");
    if (useAI && !session) return login();
    if (!useAI && !languages.slice(0, 2).includes(p.language))
      return setError("Choose English or Korean in Basic mode.");
    if (useAI && tier.voices && voice.trim()) p.voice = voice.trim();
    setBusy(true);
    setError("");
    try {
      const fields = useAI ? await request("kit", p) : draft(p);
      show(
        {
          product: p,
          fields,
          id: Date.now(),
          source: useAI ? "AI" : "Basic",
        },
        briefPhoto,
      );
    } catch (e) {
      setError(e.message + " Switch to Basic to keep working.");
    } finally {
      setBusy(false);
    }
  }
  async function rewrite(i) {
    if (!session) return login();
    setBusy(true);
    try {
      const [s] = await request("rephrase", {
        text: item.fields[i],
        tone: item.product.tone,
        purpose: sections[i],
        length: limits[i] < 80 ? "보통" : "길게",
      });
      if (s.length > limits[i])
        return notify("Rewrite too long. Kept your original.");
      setPrevious([i, item.fields[i]]);
      setField(i, s);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function copy(s) {
    try {
      await navigator.clipboard.writeText(s);
      notify("Copied to clipboard.");
    } catch {
      notify("Please allow clipboard access.");
    }
  }

  return (
    <>
      <Head>
        <title>{searchTitle}</title>
        <meta name="description" content={searchDescription} />
        <link rel="canonical" href={homeUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="GetCaption" />
        <meta property="og:url" content={homeUrl} />
        <meta property="og:title" content={searchTitle} />
        <meta property="og:description" content={searchDescription} />
        <meta
          property="og:image"
          content="https://www.getcaption.ai/mascot.webp"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "GetCaption",
              alternateName: "GetCaption.ai",
              url: homeUrl,
              description: searchDescription,
            }),
          }}
        />
      </Head>
      <header>
        <div className="top">
          <a href="/" className="brand">
            <img src="/mark.svg" alt="" width="35" height="35" />
            GetCaption
          </a>
          <nav>
            <button className="current" onClick={() => focusSection(editor)}>
              <LayoutGrid />
              Studio
            </button>
            <button aria-label="Library" onClick={() => open("Library")}>
              <Folder />
              Library{saved.length > 0 && <b>{saved.length}</b>}
            </button>
          </nav>
          <div className="utility">
            <button onClick={() => open("Plans")}>Pricing</button>
            <button
              className="guide"
              aria-label="How it works"
              onClick={() => open("How it works")}
            >
              <BookOpen />
              <span>How it works</span>
            </button>
            <button
              className="dark"
              onClick={() => (session ? signOut() : open("Sign in"))}
            >
              {session ? "Sign out" : "Sign in"}
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero storefront">
          <div className="pitch">
            <div className="eyebrow">
              <span />
              ECOMMERCE COPY STUDIO
            </div>
            <h1>
              One product.
              <br />
              <em>Nine drafts.</em>
            </h1>
            <p>
              Turn a product photo or a few details into product descriptions,
              ads and social captions. Edit every word.
            </p>
            <div className="studioActions">
              <button
                className="dark"
                disabled={busy}
                onClick={() => {
                  nameInput.current?.focus({ preventScroll: true });
                  focusSection(editor);
                }}
              >
                Start writing <ArrowRight />
              </button>
              <button onClick={() => open("Catalog")}>
                <FileSpreadsheet />
                Import CSV
              </button>
              <button
                aria-expanded={studioOpen}
                onClick={() => {
                  setStudioOpen(true);
                  focusSection(photoPanel);
                }}
              >
                <Camera /> Photo studio
              </button>
            </div>
            <button className="marketsLaunch" onClick={() => localize(product)}>
              <Globe2 /> Translate for local markets <ArrowRight />
            </button>
          </div>
          <div className="showcase">
            <div
              className="productPrint"
              role="img"
              aria-label="Amber dropper bottle of Dew Drop Serum"
            />
            <div className="draftPrint">
              <div
                className="draftModes"
                role="group"
                aria-label="Sample copy format"
              >
                {previews.map(([label, Icon], i) => (
                  <button
                    key={label}
                    aria-pressed={teaser === i}
                    onClick={() => setTeaser(i)}
                  >
                    <Icon />
                    {label}
                  </button>
                ))}
              </div>
              <blockquote aria-live="polite">
                {samples[previews[teaser][2]]}
              </blockquote>
              <button
                className="openDraft"
                disabled={busy}
                onClick={() => {
                  if (
                    item ||
                    product.name ||
                    product.features ||
                    product.target ||
                    product.category ||
                    voice
                  ) {
                    open("Sample drafts");
                    return;
                  }
                  loadExample(examples[0]);
                  setTab(teaser);
                }}
              >
                Explore all 9 drafts <ArrowUpRight />
              </button>
            </div>
          </div>
        </section>
        {studioOpen && (
          <section className="card studioPanel" ref={photoPanel}>
            <div className="row between">
              <h2>
                <Camera /> Photo studio
              </h2>
              <button
                aria-label="Close photo studio"
                onClick={() => setStudioOpen(false)}
              >
                <X />
              </button>
            </div>
            <PhotoStudio
              photography={photography}
              category={product.category}
            />
          </section>
        )}
        <div className="workspace" ref={editor}>
          <form className="card composer" onSubmit={generate}>
            <div className="row between">
              <h2>
                <Package />
                Product details
              </h2>
              <div className="row">
                <select
                  disabled={busy}
                  className="lang"
                  aria-label="Output language"
                  title="Output language"
                  {...field("language")}
                >
                  {languages.slice(0, useAI && tier.voices ? 6 : 2).map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
                {ai ? (
                  <div className="switch">
                    {["Basic", "AI"].map((t, i) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={useAI === !!i}
                        disabled={busy}
                        onClick={() => {
                          setAI(!!i);
                          if (
                            !i &&
                            !languages.slice(0, 2).includes(product.language)
                          )
                            setProduct({ ...product, language: "English" });
                        }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label="Basic mode"
                    className="mode"
                    onClick={() => open("How it works")}
                  >
                    Basic mode <Info />
                  </button>
                )}
              </div>
            </div>
            <fieldset disabled={busy}>
              {!ai && <PhotoDemo replace={hasDetails} onApply={applyPhoto} />}
              {ai &&
                (session ? (
                  <PhotoBrief
                    key={session.user.id + "-" + product.language}
                    language={product.language}
                    request={request}
                    setBusy={setBusy}
                    busy={busy}
                    hasDetails={hasDetails}
                    onApply={applyPhoto}
                  />
                ) : (
                  <button type="button" className="photoPick" onClick={login}>
                    <Sparkles />
                    Sign in to start with a product photo
                  </button>
                ))}
              {useAI && !!tier.voices && session && (
                <Voices
                  key={session.user.id}
                  id={session.user.id}
                  max={tier.voices}
                  voice={voice}
                  setVoice={setVoice}
                  notify={notify}
                />
              )}
              <div className="pair">
                <label>
                  Product name <i>*</i>
                  <input
                    {...field("name")}
                    ref={nameInput}
                    required
                    maxLength="60"
                    placeholder="e.g. Cloud Tumbler"
                  />
                </label>
                <label>
                  Category <i>*</i>
                  <div className="select">
                    <select {...field("category")} required>
                      <option value="" disabled>
                        Select category
                      </option>
                      {categories.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                    <ChevronDown />
                  </div>
                </label>
              </div>
              <label>
                Key features <i>*</i>
                <div className="area">
                  <textarea
                    {...field("features")}
                    required
                    maxLength="400"
                    placeholder="What makes it special? List materials, benefits or features, one per line."
                  />
                  <small>{product.features.length} / 400</small>
                </div>
              </label>
              <div className="pair">
                <label>
                  Target audience <span>Optional</span>
                  <input
                    {...field("target")}
                    maxLength="60"
                    placeholder="e.g. Iced coffee lovers"
                  />
                </label>
                <label>
                  Tone of voice
                  <div className="select">
                    <select {...field("tone")}>
                      {tones.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                    <ChevronDown />
                  </div>
                </label>
              </div>
              {error && <p role="alert">{error}</p>}
              <button className="primary">
                {busy ? (
                  <>
                    <LoaderCircle className="spin" />
                    Writing…
                  </>
                ) : (
                  <>
                    <Sparkles />
                    {useAI && !session
                      ? "Sign in to generate"
                      : useAI
                        ? "Generate copy · 1 credit"
                        : "Generate copy"}
                    <ArrowRight />
                  </>
                )}
              </button>
              {useAI && (
                <small>
                  {tier.name} · {tier.limit} AI credits per{" "}
                  {tier.voices ? "month" : "day"}{" "}
                  {account
                    ? " · " +
                      account.remaining +
                      " left · " +
                      account.credits +
                      " extra credits"
                    : ""}{" "}
                  · Brief shared with OpenAI.
                </small>
              )}
            </fieldset>
          </form>
          <aside className="card">
            <h2>
              <Box />
              Try an example
            </h2>
            <p>Pick a product to explore its copy.</p>
            <div className="samples">
              {examples.map((p, i) => (
                <button
                  key={p.name}
                  disabled={busy}
                  className={"sample s" + i}
                  onClick={() => loadExample(p)}
                >
                  <div>
                    <small>{p.category}</small>
                    <strong>{p.name}</strong>
                    <span>
                      View copy <ArrowUpRight />
                    </span>
                  </div>
                  <div
                    className="pic"
                    style={{ backgroundPosition: i * 50 + "% center" }}
                  />
                </button>
              ))}
            </div>
          </aside>
        </div>
        {item && (
          <section className="card output" ref={result}>
            <div className="row between">
              <div>
                <small>
                  {item.product.category} · {item.source}
                </small>
                <h2>{item.product.name}</h2>
              </div>
              <div className="row actions">
                <button
                  className="designToggle"
                  aria-expanded={design}
                  onClick={() => setDesign(!design)}
                >
                  <LayoutGrid />
                  {design ? "Back to copy" : "Design page"}
                </button>
                <button onClick={() => localize(item.product)}>
                  <Globe2 /> Localize
                </button>
                <button onClick={() => copy(publishText(item))}>
                  <Copy />
                  Copy all
                </button>
                <button onClick={() => download(item)}>
                  <Download />
                  TXT
                </button>
                <button disabled={busy} className="dark" onClick={save}>
                  <Save />
                  Save
                </button>
              </div>
            </div>
            <PageDesigner
              key={item.id}
              active={design}
              item={item}
              edit={setField}
              source={outputPhoto}
              photography={photography}
              busy={busy}
            />
            <div hidden={design}>
              <div className="tabs">
                {tabs.map((t, i) => (
                  <button
                    key={t}
                    aria-pressed={tab === i}
                    onClick={() => setTab(i)}
                  >
                    {t} <b>{groups[i].length}</b>
                  </button>
                ))}
              </div>
              {groups[tab].map((i) => (
                <article key={i}>
                  <div className="row between">
                    <label htmlFor={"out" + i}>
                      <PenLine />
                      {labels[i]}
                    </label>
                    <div className="row actions">
                      <small>
                        {item.fields[i].length} / {limits[i]}
                      </small>
                      {previous?.[0] === i && (
                        <button
                          disabled={busy}
                          onClick={() => {
                            setField(...previous);
                            setPrevious(null);
                          }}
                        >
                          <Undo2 />
                          Undo
                        </button>
                      )}
                      {ai && (
                        <button
                          disabled={busy || !item.fields[i].trim()}
                          onClick={() => rewrite(i)}
                        >
                          <RefreshCw />
                          Rewrite · 1 credit
                        </button>
                      )}
                      <button onClick={() => copy(item.fields[i])}>
                        <Copy />
                        Copy
                      </button>
                    </div>
                  </div>
                  <textarea
                    id={"out" + i}
                    rows={i < 3 ? 2 : i === 7 ? 7 : 4}
                    maxLength={limits[i]}
                    disabled={busy}
                    value={item.fields[i]}
                    onChange={(e) => setField(i, e.target.value)}
                  />
                </article>
              ))}
              <small>
                Edit any block. Check product claims before publishing and save
                your changes to the library.
              </small>
            </div>
            <div className="batch-promo">
              <div>
                <strong>More products to list?</strong>
                <p>
                  {tier.multi
                    ? "Export up to " +
                      tier.rows +
                      " products in a channel format."
                    : "Test three products from your CSV for free."}
                </p>
              </div>
              <button className="dark" onClick={() => open("Catalog")}>
                {tier.multi ? "Open catalog" : "Try CSV export"} <ArrowRight />
              </button>
            </div>
          </section>
        )}
        <ToolLinks />
        <footer>
          <span>© GetCaption</span>
          <a href="/guide">Seller guide</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <button onClick={() => open("How it works")}>How it works</button>
          <a href="mailto:getcaption.service@gmail.com">Contact</a>
        </footer>
      </main>
      <dialog
        className={panel === "Localize copy" ? "marketsDialog" : ""}
        onClose={() => setPanel("")}
        ref={dialog}
        aria-label={panel}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="modal">
          <div className="row between">
            <h2>{panel}</h2>
            <button onClick={close} aria-label="Close">
              <X />
            </button>
          </div>
          {panel === "Sample drafts" ? (
            <div className="sampleReader">
              <p>Preview only · Your product and edits are unchanged.</p>
              {[
                teaser,
                ...groups.map((_, i) => i).filter((i) => i !== teaser),
              ].map((group) => (
                <section key={group}>
                  <h3>{tabs[group]}</h3>
                  {groups[group].map((i) => (
                    <div key={i}>
                      <small>{labels[i]}</small>
                      <p>{samples[i]}</p>
                    </div>
                  ))}
                </section>
              ))}
              <button className="dark" onClick={close}>
                Back to my product
              </button>
            </div>
          ) : panel === "Localize copy" ? (
            <Markets
              onPlans={() => open("Plans")}
              product={brief}
              ai={ai}
              session={session}
              tier={tier}
              request={request}
              login={login}
            />
          ) : panel === "Plans" || panel === "Catalog" ? (
            <Plans
              catalogFirst={panel === "Catalog"}
              ai={ai}
              account={account}
              refresh={refresh}
              checkingPurchase={checkingPurchase}
              store={store}
              checkoutEnabled={checkoutEnabled}
              session={session}
              login={login}
            />
          ) : panel === "Sign in" ? (
            <>
              <h3>Welcome to GetCaption</h3>
              <p>
                Sign in for AI tools and purchases. Your saved copy stays on
                this browser.
              </p>
              {auth ? (
                <button className="dark" onClick={login}>
                  Continue with Google
                </button>
              ) : (
                <p>
                  Google sign-in is not connected yet. Basic mode works without
                  an account.
                </p>
              )}
              <p>
                <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
              </p>
              <button className="primary" onClick={close}>
                Continue with Basic
              </button>
            </>
          ) : panel === "Library" ? (
            <Library
              saved={saved}
              busy={busy}
              persist={persist}
              restore={(x) => {
                close();
                const { voice: savedVoice, ...input } = x.product;
                setProduct(input);
                setBriefPhoto(null);
                setVoice(savedVoice || "");
                setAI(ai && x.source === "AI");
                show(x);
              }}
            />
          ) : (
            <>
              <h3>1. Introduce your product</h3>
              <p>
                Add one fact per line, choose a tone and pick an output
                language. An example replaces the current brief and results.
              </p>
              <h3>2. Choose your copy</h3>
              <p>
                Basic mode uses local templates.{" "}
                {ai
                  ? "AI sends your brief to OpenAI. Rewrites use credits. We try to restore credits if generation fails."
                  : "AI is currently offline."}{" "}
                Check every claim before publishing.
              </p>
              <h3>3. Save or export</h3>
              <p>
                Save before switching products. Your library is local to this
                browser. Download a TXT file or select saved sets in Library to
                export a CSV.
              </p>
              <button className="primary" onClick={close}>
                Get started <ArrowRight />
              </button>
            </>
          )}
        </div>
      </dialog>
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </>
  );
}
