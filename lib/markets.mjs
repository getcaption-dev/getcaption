import { examples } from "./studio.mjs";
import { languages } from "./plans.mjs";
import { validProduct } from "./options.mjs";
import Papa from "papaparse";

export const markets = {
  US: [
    "United States",
    "en",
    "Shop now",
    "What stands out",
    "Take a closer look",
    "Amazon",
  ],
  KR: [
    "South Korea",
    "ko",
    "상품 자세히 보기",
    "상품 특징",
    "이런 점을 눈여겨보세요",
    "Naver Smart Store",
  ],
  JP: ["Japan", "ja", "商品を見る", "商品の特長", "注目のポイント", "Rakuten"],
  FR: [
    "France",
    "fr",
    "Découvrir le produit",
    "Caractéristiques",
    "À découvrir",
    "Amazon",
  ],
  DE: [
    "Germany",
    "de",
    "Produkt ansehen",
    "Produktdetails",
    "Auf einen Blick",
    "Amazon",
  ],
  ES: [
    "Spain",
    "es",
    "Ver producto",
    "Características",
    "Lo más destacado",
    "Amazon",
  ],
};
export const lang = {
  en: languages[0],
  ko: languages[1],
  ja: languages[5],
  fr: languages[3],
  de: languages[4],
  es: languages[2],
};
export const channels = [
  "Listing",
  "Shopify",
  "Etsy",
  "Instagram",
  "TikTok",
  "SEO",
];
const samples = {
  ko: [
    [
      "가벼운 수분 베이스, 무향 포뮬러, 30 ml 스포이드 용기",
      "간결한 스킨케어를 선호하는 분",
      "세럼",
    ],
    [
      "라벤더 컬러, 600 ml 용량, 분리형 빨대, 이중벽 단열 구조",
      "아이스커피를 즐기는 분",
      "텀블러",
    ],
    [
      "제주산 말차, 쌉싸름한 단맛, 한 잔씩 개별 포장",
      "홈카페를 즐기는 분",
      "말차라떼",
    ],
  ],
  ja: [
    [
      "軽い使い心地の水性ベース、無香料、30 ml スポイト付きボトル",
      "シンプルなスキンケアが好きな方",
      "美容液",
    ],
    [
      "ラベンダーカラー、容量 600 ml、取り外せるストロー、断熱二重構造",
      "アイスコーヒーが好きな方",
      "タンブラー",
    ],
    [
      "済州島産の抹茶、ほろ苦い甘さ、一杯分ずつ個包装",
      "おうちカフェを楽しむ方",
      "抹茶ラテ",
    ],
  ],
  fr: [
    [
      "Texture légère à base d’eau, sans parfum, flacon compte-gouttes de 30 ml",
      "les adeptes des soins minimalistes",
      "sérum",
    ],
    [
      "Finition lavande, capacité de 600 ml, paille amovible, double paroi isolante",
      "les amateurs de café glacé",
      "gobelet",
    ],
    [
      "Matcha cultivé à Jeju, douceur légèrement amère, sachets individuels",
      "les amateurs de café maison",
      "matcha latte",
    ],
  ],
  de: [
    [
      "Leichte Textur auf Wasserbasis, ohne Duftstoffe, 30 ml Pipettenflasche",
      "Fans minimalistischer Hautpflege",
      "Serum",
    ],
    [
      "Lavendelfarben, 600 ml Fassungsvermögen, abnehmbarer Strohhalm, doppelwandige Isolierung",
      "Eiskaffeefans",
      "Trinkbecher",
    ],
    [
      "Matcha aus Jeju, süßherber Geschmack, einzeln portionierte Beutel",
      "Café-Fans zu Hause",
      "Matcha Latte",
    ],
  ],
  es: [
    [
      "Textura ligera de base acuosa, sin perfume, frasco con gotero de 30 ml",
      "amantes del cuidado facial minimalista",
      "sérum",
    ],
    [
      "Acabado lavanda, capacidad de 600 ml, pajita extraíble, doble pared aislante",
      "amantes del café con hielo",
      "vaso térmico",
    ],
    [
      "Matcha cultivado en Jeju, sabor dulce con un toque amargo, sobres individuales",
      "amantes del café en casa",
      "matcha latte",
    ],
  ],
};
export function sampleFor(p, code) {
  const i = examples.findIndex(
    (x) =>
      x.features === p.features &&
      x.target === p.target &&
      x.name === p.name &&
      x.category === p.category,
  );
  if (i < 0 || !samples[code]) return null;
  const [features, target, keyword] = samples[code][i];
  return { features, target, keyword };
}
export function validTranslation(body) {
  return (
    body &&
    Object.keys(body).length === 3 &&
    typeof body.market === "string" &&
    Object.hasOwn(markets, body.market) &&
    typeof body.from === "string" &&
    Object.hasOwn(lang, body.from) &&
    validProduct(body.product) &&
    !Object.hasOwn(body.product, "voice") &&
    body.product.language === lang[markets[body.market][1]]
  );
}
const measures = (s) =>
  s.match(
    /\d+(?:[.,]\d+)?(?:\s?(?:fl oz|mAh|MHz|GHz|ml|kg|mm|cm|oz|lb|GB|TB|km|mg|g|L|W|V|%)(?![A-Za-z]))?/gi,
  ) || [];
// Copy may omit or repeat facts, but should not invent quantities.
export function checkCopyFacts(p, values) {
  const norm = (s) => s.normalize("NFKC").replace(/\s/g, "").toLowerCase();
  const source = [p.name, p.features, p.target].join("\n").normalize("NFKC");
  const facts = new Set(measures(source).map(norm));
  for (const value of values) {
    const text = value.normalize("NFKC");
    if (measures(text).some((x) => !facts.has(norm(x))))
      throw Error("Unsupported quantity");
    if (
      p.category === "Beauty" &&
      /\b(?:absorbs?|absorption|absorbing)\b/i.test(text) &&
      !/\b(?:absorbs?|absorption|absorbing)\b/i.test(source)
    )
      throw Error("Unsupported absorption claim");
  }
}
export function checkTranslation(p, out) {
  if (
    !out ||
    typeof out.features !== "string" ||
    !out.features.trim() ||
    out.features.length > 800 ||
    typeof out.target !== "string" ||
    Boolean(p.target.trim()) !== Boolean(out.target.trim()) ||
    out.target.length > 160 ||
    typeof out.keyword !== "string" ||
    out.keyword.length > 60 ||
    !out.keyword.trim()
  )
    throw Error("Check translated fields.");
  const units = (s) =>
    measures(s)
      .map((x) => x.replace(/\s/g, ""))
      .sort()
      .join("|");
  if (
    units(p.features) !== units(out.features) ||
    units(p.target) !== units(out.target) ||
    measures(out.keyword).length
  )
    throw Error("Numbers or units changed. Review the translation.");
  return {
    features: out.features.trim(),
    target: out.target.trim(),
    keyword: out.keyword.trim(),
  };
}
export async function deviceTranslation(p, from, to, api, signal) {
  if (!api)
    throw Error(
      "Device translation unavailable. Enter your own translation below.",
    );
  const engine = await api.create({
    sourceLanguage: from,
    targetLanguage: to,
    signal,
  });
  try {
    const features = await engine.translate(p.features, { signal });
    const target = p.target ? await engine.translate(p.target, { signal }) : "";
    const keyword = await engine.translate(p.category, { signal });
    return checkTranslation(p, { features, target, keyword });
  } finally {
    engine.destroy?.();
  }
}
const words = (s) =>
  s
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
function unique(list) {
  const used = new Set();
  return list.filter((x) => {
    const key = x.toLowerCase();
    if (!x || used.has(key)) return false;
    used.add(key);
    return true;
  });
}
export function compose(name, local, market) {
  const [, code, cta, details, hook, store] = markets[market];
  const points = local.features
    .split(/[\n;•、，]|,(?!\d)/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!points.length) points.push(local.features);
  const audience = local.target.trim();
  const intro = audience
    ? {
        ko: audience + "에게 추천하는 " + name,
        ja: audience + "におすすめの" + name,
        en: name + " for " + audience,
        fr: name + " pour " + audience,
        de: name + " für " + audience,
        es: name + " para " + audience,
      }[code]
    : name;
  const terms = unique([local.keyword, name, ...points, audience].map(words));
  const tags = unique(
    terms
      .map((x) => x.replaceAll(" ", ""))
      .filter((x) => x.length <= 30 && /\p{L}/u.test(x) && !/^\d/.test(x)),
  )
    .slice(0, 5)
    .map((x) => "#" + x)
    .join(" ");
  const etsy = unique(
    terms.flatMap((x) => (Array.from(x).length <= 20 ? [x] : x.split(" "))),
  )
    .filter((x) => Array.from(x).length <= 20)
    .slice(0, 13);
  const title = unique([name, local.keyword, points[0]]).join(" · ");
  const bullets = points.map((x) => "• " + x).join("\n");
  const listTitle =
    {
      KR: unique([name, local.keyword, ...points.slice(0, 2)]).join(" "),
      JP:
        (local.keyword ? "【" + local.keyword + "】" : "") +
        name +
        " " +
        points[0],
    }[market] ||
    unique([name, local.keyword, ...points.slice(0, 2)]).join(", ");
  const lines = (...items) => items.filter(Boolean).join("\n\n");
  return {
    Listing: {
      name: store,
      fields: [
        ["Product title", listTitle],
        ["Key features", bullets],
      ],
    },
    Shopify: {
      name: "Shopify",
      fields: [
        ["Heading", intro],
        ["Product description", lines(details, bullets, cta)],
      ],
    },
    Etsy: {
      name: "Etsy",
      fields: [
        ["Listing title", title],
        ["Search tags", etsy.join(", ")],
      ],
    },
    Instagram: {
      name: "Instagram",
      fields: [
        ["Caption", lines(intro, points.join(" · "), cta)],
        ["Hashtags", tags],
      ],
    },
    TikTok: {
      name: "TikTok",
      fields: [
        ["Opening shot", name + " — " + points[0]],
        ["Voiceover", lines(hook, points.join(" / "), cta)],
        ["Hashtags", tags],
      ],
    },
    SEO: {
      name: "Search",
      fields: [
        ["Page title", title],
        [
          "Meta description",
          lines(intro, points.join(" · "), cta).replace(/\n+/g, " "),
        ],
        ["Keyword ideas", terms.join(", ")],
      ],
    },
  };
}
export function campaignCsv(market, product, blocks) {
  return (
    "\ufeff" +
    Papa.unparse(
      [
        ["market", "product", "channel", "field", "copy"],
        ...blocks.flatMap((b) =>
          b.fields.map(([label, value]) => [
            market,
            product,
            b.name,
            label,
            value,
          ]),
        ),
      ],
      { escapeFormulae: /^[\s\u0000-\u001f]*[=+@\-\t\r]/ },
    )
  );
}
