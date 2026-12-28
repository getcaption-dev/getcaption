import { useState, useEffect, useRef } from "react";
import Script from "next/script";
import { publisher } from "../lib/publisher.mjs";
export default function Ad() {
  const client = publisher;
  const slot = process.env.NEXT_PUBLIC_ADSENSE_SLOT;
  const el = useRef();
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded && el.current && !el.current.dataset.requested) {
      el.current.dataset.requested = "1";
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    }
  }, [loaded]);
  if (
    process.env.NEXT_PUBLIC_ADS_ENABLED !== "true" ||
    !/^ca-pub-\d{16}$/.test(client) ||
    !/^\d+$/.test(slot)
  )
    return null;
  return (
    <section className="ad">
      <small>Advertisement</small>
      <Script
        id="adsense"
        strategy="lazyOnload"
        crossOrigin="anonymous"
        src={
          "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" +
          client
        }
        onReady={() => setLoaded(true)}
      />
      <ins
        className="adsbygoogle"
        ref={el}
        style={{ display: "block" }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </section>
  );
}
