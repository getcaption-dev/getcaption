import { directory } from "./tool-directory.mjs";
const rows = [
  [
    "description",
    "Write a product description from a name and a few facts. Get a short intro, a feature list and a closing line you can edit before publishing.",
    "Canvas market tote",
    "Wide cotton straps\nInterior key pocket\nFlat base",
    "weekend shoppers",
    "Which details belong in the first line?",
    "Start with the feature a buyer might otherwise miss in the photo. For this tote, the inside pocket is a stronger opening than its visible color.",
    "Inside the tote",
    "A key pocket keeps small items separate from the groceries. Wide straps and a flat base complete the design.",
  ],
  [
    "shopify",
    "Build a Shopify product page with a short opening, scannable specifications and a next step for shoppers. Copy each section separately.",
    "Cloud Tumbler",
    "600 ml capacity\nLavender finish\nRemovable straw",
    "iced coffee fans",
    "Where should I put variant information?",
    "Keep facts shared by every variant in the main description. Move color or size into the variant selector when the shopper can choose between options.",
    "Above the fold",
    "Room for 600 ml of iced coffee. Choose your finish, then check the straw and lid details before adding it to your cart.",
  ],
  [
    "etsy",
    "Draft an Etsy listing title, an opening paragraph and tag ideas for a handmade item. Check tag length while you edit.",
    "Stoneware mug",
    "Speckled glaze\nRound handle\nWheel thrown",
    "coffee lovers",
    "How can I distinguish similar pieces?",
    "Name the item first, then choose a finish or technique that distinguishes this piece. If the glaze varies, describe the range and show a second example in the photos.",
    "Listing title",
    "Stoneware mug with speckled glaze and round handle",
  ],
  [
    "instagram",
    "Turn a product detail into an Instagram feed caption, a Story prompt and a short set of hashtags. Preview the opening before you post.",
    "Dew Drop Serum",
    "Fragrance-free formula\nWater-based texture\nDropper bottle",
    "skincare minimalists",
    "What should appear before the caption gets cut off?",
    "Use the opening to give context the photo cannot convey. A bottle photo shows the packaging. The caption can tell shoppers that the formula is fragrance-free.",
    "Feed opener",
    "Prefer a fragrance-free routine? Meet Dew Drop Serum. Which step comes first in your morning routine?",
  ],
  [
    "tiktok",
    "Plan a TikTok product video with a short hook, a shot list and a caption. Match each claim to something viewers can see on screen.",
    "Pocket tripod",
    "Folding legs\nAdjustable phone clamp\nSwivel head",
    "solo creators",
    "How do I turn features into shots?",
    "Start with a close-up of the folded tripod. Open the legs in one shot, then show the clamp holding a phone. Film the swivel from the side so the movement is visible.",
    "Opening shot",
    "Start with the phone resting against a pile of books. Cut to the tripod unfolding on the same desk.",
  ],
  [
    "tags",
    "Generate relevant product hashtags from your item, niche and audience. Remove duplicates and choose the tags that fit your post.",
    "Matcha latte",
    "Home cafe\nTea ritual\nMatcha recipe",
    "tea lovers",
    "Which tags should I keep?",
    "Pick one tag naming the product, one describing the use and one that matches the audience. A recipe tag only makes sense if your post actually shows a recipe.",
    "Three focused tags",
    "#MatchaLatte #HomeCafe #TeaLovers",
  ],
  [
    "ads",
    "Compare three product ad angles side by side. Start with a feature, a shopper or a question and choose a call to action for your campaign.",
    "Weekender bag",
    "Separate shoe pocket\nRemovable shoulder strap\nZip closure",
    "weekend travelers",
    "How do I compare two ad versions?",
    "Keep the photo, audience, budget and destination unchanged. Vary the first line alone, then compare purchases per visit as well as clicks.",
    "Question-led ad",
    "Where do your running shoes go after a long weekend? The Weekender bag gives them a pocket of their own.",
  ],
  [
    "title",
    "Create short product titles for listings and search results. Compare a product-first title with a detail-first version and check character counts.",
    "Linen napkins",
    "Sage green\nSet of four\nHemstitched edge",
    "hosts",
    "How long should my title be?",
    "Use the shortest version that still distinguishes the item. Screen widths vary. Preview a narrow result and make sure the product and pack size are still clear.",
    "Compact title",
    "Linen napkins, set of four in sage green",
  ],
  [
    "photo",
    "Prepare a studio product photo with free cutout, lighting and shadow tools. Open the full studio for optional AI reshoots on Pro and Business.",
    "",
    "",
    "",
    "",
    "How do I keep a product accurate?",
    "Start with a clear, evenly lit photo. Zoom in on the label and edges after editing. A generated reshoot can change lettering or shape. Use a local cutout when exact details matter.",
    "Catalog setup",
    "For a pale tumbler, try a white backdrop with a short soft shadow. Compare the straw and rim with your source before exporting.",
  ],
  [
    "background",
    "Replace a product background with matte paper, sunlit marble or your own scene in your browser. Adjust reflections and export a finished product shot.",
    "",
    "",
    "",
    "",
    "Why does the product look like it is floating?",
    "Align the base with the surface and check where the shadow begins. For matte paper, keep reflection at zero. For polished stone, add a faint reflection directly below the base.",
    "Two surfaces to try",
    "Compare the tumbler on matte paper and sunlit marble. Keep the same angle and size so the material change is easy to judge.",
  ],
];
export const tools = Object.fromEntries(
  Object.keys(directory).map((slug, i) => {
    const [id, intro, name, features, target, question, answer, example, copy] =
      rows[i];
    return [
      slug,
      {
        slug,
        title: directory[slug],
        id,
        intro,
        name,
        features,
        target,
        question,
        answer,
        example,
        copy,
      },
    ];
  }),
);
const unique = (list) => [
  ...new Map(list.filter(Boolean).map((s) => [s.toLowerCase(), s])).values(),
];
export function generateFields(id, form) {
  const name = form.name.trim(),
    who = form.target.trim();
  const facts = unique(
    form.features.split(/[\n;]+/).map((s) => s.trim().replace(/[.!]+$/, "")),
  );
  if (!name || !facts.length) return [];
  const lead = facts[0],
    rest = facts.slice(1),
    audience = who ? " for " + who : "";
  const words = unique(
    [name, ...facts, who]
      .flatMap((s) => s.split(/[,，]+/))
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const tags = unique(
    words.map((s) =>
      s
        .match(/[\p{L}\p{N}]+/gu)
        ?.map((w) => w[0].toUpperCase() + w.slice(1))
        .join(""),
    ),
  ).map((t) => "#" + t);
  const list = facts.map((s) => "• " + s).join("\n");
  const headline = name + " — " + lead;
  const detail = facts.join(". ") + ".";
  const caption = "Meet " + name + audience + ". " + detail;
  const action = form.action || "Shop now";
  switch (id) {
    case "description":
      return [
        ["Short description", caption],
        ["Product details", list],
        ["Closing line", "Take a closer look at " + name + "."],
      ];
    case "shopify":
      return [
        ["Product heading", name],
        ["Storefront intro", name + audience + ". " + lead + "."],
        ["Specifications", list],
        ["Button", action],
      ];
    case "etsy":
      return [
        ["Listing title", [name, ...facts].join(", ")],
        ["First paragraph", caption],
        [
          "Tag ideas",
          unique(
            words.flatMap((s) =>
              s.length <= 20
                ? [s]
                : s.split(/\s+/).filter((t) => t.length > 2 && t.length <= 20),
            ),
          )
            .slice(0, 13)
            .join(", ") || "Shorten your keywords to suggest tags.",
        ],
      ];
    case "instagram":
      return [
        ["Feed caption", caption + "\n\nWhich detail caught your eye?"],
        [
          "Story poll",
          rest.length
            ? "Pick a favorite\n" + lead + " / " + rest[0]
            : "Would you try " + name + "?\nYes / Tell me more",
        ],
        ["Hashtags", tags.slice(0, 5).join(" ")],
      ];
    case "tiktok":
      return [
        ["Opening hook", "Watch " + name + " in action."],
        [
          "Shot list",
          facts
            .slice(0, 5)
            .map((x, i) => i * 3 + "–" + (i * 3 + 3) + "s · Show " + x)
            .join("\n"),
        ],
        [
          "Video caption",
          headline +
            ". Which detail should we test next?\n" +
            tags.slice(0, 3).join(" "),
        ],
      ];
    case "tags":
      return tags.length ? [["Hashtags", tags.join(" ")]] : [];
    case "ads":
      return [
        ["Feature first", headline + ". " + action + "."],
        [
          "Audience first",
          (who ? "For " + who + " — " : "Discover ") +
            name +
            ". " +
            detail +
            " " +
            action +
            ".",
        ],
        [
          "Question first",
          "What sets " + name + " apart? " + detail + " " + action + ".",
        ],
      ];
    case "title":
      return [
        ["Product first", headline],
        ["Detail first", lead + " | " + name],
        ["Full listing", [name, ...facts].join(" · ")],
      ];
    default:
      return [];
  }
}
