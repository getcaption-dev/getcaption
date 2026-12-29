import ToolLanguages from "../components/ToolLanguages";
import Head from "next/head";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import dynamic from "next/dynamic";
import { ArrowRight, Copy, RotateCcw, Sparkles } from "lucide-react";
import ToolLinks from "../components/ToolLinks";
import { tools, generateFields } from "../lib/seller-tools.mjs";
const PhotoStudio = dynamic(() => import("../components/PhotoStudio"));
function PhotoTool({ id }) {
  const { data: session } = useSession();
  const [member, setMember] = useState(null);
  useEffect(() => {
    if (!session?.user?.id) return;
    const ctrl = new AbortController();
    fetch("/api/billing/access", { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!ctrl.signal.aborted && ["pro", "business"].includes(data?.plan))
          setMember(session.user.id);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [session?.user?.id]);
  async function scene(_, body) {
    const res = await fetch("/api/scene", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error || "Unable to prepare a scene.");
    return data.captions;
  }
  return (
    <PhotoStudio
      source={id === "photo" ? 0 : 1}
      photography={{
        landing: true,
        reshoot: id === "photo",
        run: member && member === session?.user?.id ? scene : null,
      }}
    />
  );
}
export function getStaticPaths() {
  return {
    paths: Object.keys(tools).map((tool) => ({ params: { tool } })),
    fallback: false,
  };
}
export function getStaticProps({ params }) {
  return { props: { tool: tools[params.tool] } };
}

function Writer({ tool }) {
  const { id, name, features, target } = tool;
  const sample = { name, features, target, action: "Shop now" };
  const [form, set] = useState(sample),
    [skipped, skip] = useState([]),
    [message, say] = useState("");
  const tags = id === "tags";
  const props = (k) => ({
    value: form[k],
    onChange: (e) => {
      set({ ...form, [k]: e.target.value });
      skip([]);
      say("");
    },
  });
  const rows = generateFields(id, form);
  const all = tags && rows.length ? rows[0][1].split(" ") : [];
  const chosen = all.filter((t) => !skipped.includes(t));
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      say("Copied to clipboard.");
    } catch {
      say("Select the text and copy it manually.");
    }
  }
  function send() {
    try {
      sessionStorage.setItem(
        "gc.tool",
        JSON.stringify({
          name: form.name.trim(),
          features: form.features.trim(),
          target: form.target.trim(),
          language: "English",
          category: "Other",
          tone: "Friendly",
        }),
      );
      location.assign("/#brief");
    } catch {
      say("Allow session storage or copy the text manually.");
    }
  }
  return (
    <div className="sellerWork card">
      <div className="sellerForm">
        <div className="row between">
          <h2>Product details</h2>
          <button
            type="button"
            onClick={() => {
              set(sample);
              skip([]);
              say("");
            }}
          >
            <RotateCcw size={14} />
            Example
          </button>
        </div>
        <label>
          Product name
          <input {...props("name")} maxLength={60} placeholder={name} />
        </label>
        <label>
          {tags ? "Product topics" : "Key features"}
          <textarea
            {...props("features")}
            rows={4}
            maxLength={400}
            placeholder={features}
          />
          <small>One {tags ? "topic" : "fact"} per line</small>
        </label>
        <label>
          Audience (optional)
          <input {...props("target")} maxLength={60} placeholder={target} />
        </label>
        {["ads", "shopify"].includes(id) && (
          <label>
            Call to action
            <select {...props("action")}>
              {[
                "Shop now",
                "Learn more",
                "View details",
                "Add to cart",
                "Choose a color",
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
        <button className="dark" disabled={!rows.length} onClick={send}>
          <Sparkles size={16} />
          Continue in AI studio <ArrowRight size={16} />
        </button>
        <small>
          Free templates run in this browser. AI uses credits only when you
          generate in the studio.
        </small>
      </div>
      <section className="sellerResult" aria-label="Live preview">
        <div className="row between">
          <h2>{tags ? "Select hashtags" : "Live preview"}</h2>
          <button
            disabled={tags ? !chosen.length : !rows.length}
            onClick={() =>
              copy(tags ? chosen.join(" ") : rows.map((r) => r[1]).join("\n\n"))
            }
          >
            <Copy size={15} />
            {tags ? "Copy selected" : "Copy all"}
          </button>
        </div>
        {!rows.length ? (
          <p>
            Enter a product and at least one {tags ? "topic" : "feature"} to
            start.
          </p>
        ) : tags ? (
          <>
            <div className="tagSet">
              {all.map((t) => (
                <button
                  key={t}
                  aria-pressed={chosen.includes(t)}
                  onClick={() => {
                    skip(
                      chosen.includes(t)
                        ? [...skipped, t]
                        : skipped.filter((v) => v !== t),
                    );
                    say("");
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            <p>{chosen.join(" ")}</p>
            <small>
              {chosen.length} selected · Tap a tag to include or remove it.
            </small>
          </>
        ) : (
          rows.map(([label, value]) => (
            <div key={label} className="sellerLine">
              <div className="row between">
                <strong>{label}</strong>
                <button
                  aria-label={"Copy " + label}
                  onClick={() => copy(value)}
                >
                  {Array.from(value).length} characters <Copy size={14} />
                </button>
              </div>
              <p>{value}</p>
            </div>
          ))
        )}
        <small role="status">{message}</small>
      </section>
    </div>
  );
}
export default function SellerTool({ tool }) {
  const { title, slug, id, intro, question, answer, example, copy } = tool;
  const photo = id === "photo" || id === "background";
  const url = "https://www.getcaption.ai/" + slug;
  const fullTitle = (id === "photo" ? "" : "Free ") + title + " | GetCaption";
  return (
    <>
      <Head>
        <title>{fullTitle}</title>
        <meta name="description" content={intro} />
        <link rel="canonical" href={url} />
        <meta property="og:url" content={url} />
        <meta property="og:title" content={fullTitle} />
        <meta property="og:description" content={intro} />
        <meta property="og:site_name" content="GetCaption" />
      </Head>
      <header>
        <div className="top sellerTop">
          <a className="brand" href="/">
            <img alt="" src="/mark.svg" width="32" height="32" />
            GetCaption
          </a>
          <a className="dark" href={photo ? "/#photos" : "/"}>
            Open studio <ArrowRight size={15} />
          </a>
        </div>
      </header>
      <main className="sellerPage">
        <div className="sellerIntro">
          <div className="eyebrow">
            <span />
            {photo ? "PRODUCT PHOTOS" : "SELLER TOOLS"}
          </div>
          <h1>{title}</h1>
          <p>{intro}</p>
          <ToolLanguages slug={slug} />
        </div>
        {photo ? (
          <section className="card studioPanel">
            <div className="row between">
              <h2>Free photo editor</h2>
              <a href="/#photos">
                AI studio · Pro &amp; Business <ArrowRight size={15} />
              </a>
            </div>
            <PhotoTool key={id} id={id} />
          </section>
        ) : (
          <Writer key={id} tool={tool} />
        )}
        <section className="sellerTips">
          <div>
            <h2>{question}</h2>
            <p>{answer}</p>
          </div>
          <div>
            <strong>{example}</strong>
            <p>{copy}</p>
          </div>
        </section>
        <ToolLinks current={slug} />
        <footer>
          <span>© GetCaption</span>
          <a href="/guide">Seller guide</a>
          <a href="/#pricing">Pricing</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="/contact">Contact</a>
        </footer>
      </main>
    </>
  );
}
