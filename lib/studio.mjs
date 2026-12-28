import { categories, tones, labels, limits } from "./options.mjs";
export const examples = [
  {
    name: "Dew Drop Serum",
    category: categories[0],
    features:
      "Lightweight water-based texture, fragrance-free formula, 30 ml dropper bottle",
    target: "minimalist skincare fans",
    tone: tones[2],
    language: "English",
  },
  {
    name: "Cloud Tumbler",
    category: categories[1],
    features:
      "Lavender finish, 600 ml capacity, removable straw, double-wall insulation",
    target: "iced coffee lovers",
    tone: tones[0],
    language: "English",
  },
  {
    name: "Jeju Matcha Latte",
    category: categories[2],
    features:
      "Jeju-grown matcha, bittersweet finish, individually portioned sachets",
    target: "home café enthusiasts",
    tone: tones[1],
    language: "English",
  },
];
const scenes = [
  "매일의 스킨케어",
  "일상의 작은 습관",
  "기다려지는 한 입",
  "오늘의 스타일",
  "손끝에서 시작되는 변화",
  "내 공간의 분위기",
  "함께하는 하루",
  "나를 위한 선택",
];
export function clip(value, max) {
  if (value.length <= max) return value;
  return (
    value
      .slice(0, max - 1)
      .replace(/[\uD800-\uDBFF]$/, "")
      .trimEnd() + "…"
  );
}
export function draft(p) {
  const { name, features, category, tone, target } = p;
  const points = features
    .split(/(?:\n|[,，]\s+|[;•])/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!points.length) points.push(features);
  const [first, second] = points;
  const scene = scenes[categories.indexOf(category)];
  const variant = tones.indexOf(tone);
  const lead = [
    scene + "에 어울리는 선택",
    scene + ", 조금 더 특별하게",
    scene + "의 새로운 기준",
    scene + ", 이렇게 바꿔볼까요?",
    category + " 선택 가이드",
    scene + ", 바꾸고 싶다면",
  ][variant];
  const action = [
    "자세히 살펴보기",
    "내 일상에 담아보기",
    "컬렉션 살펴보기",
    "지금 만나볼까요?",
    "상품 정보 확인하기",
    "지금 확인하기",
  ][variant];
  const particle = (word) => {
    const code = word.charCodeAt(word.length - 1) - 44032;
    return code >= 0 && code < 11172 && code % 28 ? "을" : "를";
  };
  const who = target ? target + particle(target) + " 위한 " : "";
  if (p.language === "English") {
    const opening = [
      "Meet",
      "Make time for",
      "Discover",
      "Say hello to",
      "Explore",
      "Make room for",
    ][variant];
    const cta = [
      "Shop now",
      "Find your favorite",
      "Explore the collection",
      "Take a closer look",
      "View product details",
      "Get yours",
    ][variant];
    const lower = (t) => t.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase());
    const scene = [
      "Your daily routine",
      "Your daily ritual",
      "A moment to savor",
      "Your look",
      "Your setup",
      "Your space",
      "Time together",
      "The everyday",
    ][categories.indexOf(category)];
    const hero = target ? name + " for " + target : opening + " " + name;
    const detail = lower(first);
    const bullets = points.map((x) => "• " + x).join("\n");
    const tag = name.replace(/[^a-zA-Z0-9가-힣]/g, "");
    const titleCase = (value) => value.charAt(0).toUpperCase() + value.slice(1);
    const ads = [
      opening + " " + name + ". " + titleCase(first) + ".",
      target
        ? "For " +
          target +
          " — " +
          name +
          ". " +
          titleCase(second || first) +
          "."
        : scene + ", reimagined. " + name + ".",
      titleCase(points[2] || second || first) + " — that’s " + name + ".",
    ];
    const story =
      opening +
      " " +
      name +
      (target ? ", made for " + target : "") +
      ". The details start with " +
      detail +
      (second ? " and " + lower(second) : "") +
      ".";
    const post =
      scene +
      ", meet " +
      name +
      ".\n\n" +
      bullets +
      "\n\n" +
      cta +
      (tag ? "  #" + tag : "");
    // Curated examples apply only when all product facts and tone are unchanged.
    const example = examples.findIndex((row) =>
      Object.keys(row).every((key) => row[key] === p[key]),
    );
    const previews = [
      [
        "A dropper, a few drops, and a lighter start to your routine.",
        "Keep the serum. Skip the fragrance. Meet Dew Drop.",
        "A lightweight water-based serum in a 30 ml dropper bottle.",
        "A lighter layer for your daily routine",
        "Dew Drop pairs a water-based texture with a fragrance-free formula. Use the dropper to choose how much serum goes into each application.",
      ],
      [
        "Iced coffee for the commute? Bring 600 ml in lavender.",
        "The best part after the last sip? A straw you can take out to wash.",
        "Lavender on the outside. Double-wall insulation inside. Meet the Cloud Tumbler.",
        "Your morning coffee, dressed in lavender",
        "Fill the Cloud Tumbler with up to 600 ml of your favorite drink. Its double-wall design adds insulation, and the straw lifts out when it’s time to wash up.",
      ],
      [
        "Bring the matcha bar home, one sachet at a time.",
        "No measuring spoon? No problem. Your Jeju matcha comes in individual portions.",
        "Jeju-grown matcha with a bittersweet finish, ready for your home café.",
        "Your home café starts with Jeju matcha",
        "Open a single-serve sachet and make a latte at your own pace. Jeju-grown matcha brings a bittersweet finish to each cup.",
      ],
    ];
    if (example >= 0)
      return [
        ...previews[example],
        bullets,
        cta,
        post,
        name + " | " + points.slice(0, 2).join(" · "),
      ];
    return [
      ...ads,
      hero,
      story,
      bullets,
      cta,
      post,
      name + " | " + points.slice(0, 2).join(" · "),
    ].map((v, i) => clip(v.replace(/\.{2,}/g, "."), limits[i]));
  }
  const headline = who + name;
  const feature = clip(first, 32);
  const hooks = [
    feature + ", " + name,
    lead + " | " + name,
    target ? headline : name + "의 매력, " + (second || feature),
  ];
  const intro = [
    target ? target + "께 소개해요." : "",
    name + "에서 가장 먼저 눈여겨볼 부분은 ‘" + clip(first, 82) + "’입니다.",
    second ? "‘" + clip(second, 72) + "’도 함께 확인해 보세요." : "",
  ]
    .filter(Boolean)
    .join(" ");
  const tags = [name, category]
    .map((t) => t.replace(/[^가-힣a-zA-Z0-9]/g, ""))
    .filter(Boolean)
    .map((t) => "#" + t)
    .join(" ");
  const post =
    lead +
    "\n" +
    name +
    "\n\n" +
    points
      .slice(0, 3)
      .map((s) => "✓ " + clip(s, 50))
      .join("\n") +
    "\n\n" +
    action +
    "\n" +
    tags;
  const fields = [
    ...hooks,
    lead + "\n" + name,
    intro,
    points.map((x) => "• " + x).join("\n"),
    action,
    post,
    name + " " + points.slice(0, 2).join(" "),
  ];
  return fields.map((s, i) => clip(s, limits[i]));
}
export function publishText(item) {
  return item.fields.map((s, i) => "[" + labels[i] + "]\n" + s).join("\n\n");
}
export function download(item) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + publishText(item)], {
      type: "text/plain;charset=utf-8",
    }),
  );
  link.download =
    item.product.name.replace(/[^가-힣a-zA-Z0-9_-]/g, "_") + "_GetCaption.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
