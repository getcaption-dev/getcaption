import { languages } from "./plans.mjs";
export const purposes = [
  "쇼핑몰 광고",
  "상세페이지",
  "구매 유도",
  "SNS 게시글",
  "검색 제목",
  "유튜브 제목",
  "쇼츠 제목",
  "인스타그램 캡션",
  "블로그 제목",
  "제품 설명",
  "브랜드 슬로건",
  "자기소개",
  "이메일 제목",
];
export const tones = [
  "Friendly",
  "Warm",
  "Premium",
  "Playful",
  "Direct",
  "Bold",
];
export const lengths = ["짧게", "보통", "길게"];
export const sizes = ["15~25자", "25~45자", "45~75자"];
export const categories = [
  "Beauty",
  "Home & living",
  "Food & drink",
  "Fashion",
  "Tech",
  "Interiors",
  "Pets",
  "Other",
];
export const labels = [
  "Ad A",
  "Ad B",
  "Ad C",
  "Headline",
  "Product story",
  "Selling points",
  "Call to action",
  "Social caption",
  "Search title",
];
export const limits = [120, 120, 120, 150, 480, 500, 80, 450, 160];
export const sections = [
  "쇼핑몰 광고",
  "쇼핑몰 광고",
  "쇼핑몰 광고",
  "상세페이지",
  "상품 소개",
  "추천 포인트",
  "구매 유도",
  "SNS 게시글",
  "검색 제목",
];
export function validProduct(p) {
  if (
    !p ||
    typeof p !== "object" ||
    Object.keys(p).length !== (Object.hasOwn(p, "voice") ? 7 : 6)
  )
    return false;
  return (
    languages.includes(p.language) &&
    (!Object.hasOwn(p, "voice") ||
      (typeof p.voice === "string" && p.voice.length <= 180)) &&
    categories.includes(p.category) &&
    tones.includes(p.tone) &&
    [
      ["name", 60],
      ["features", 400],
      ["target", 60],
    ].every(
      ([k, n]) =>
        typeof p[k] === "string" &&
        p[k].length <= n &&
        (k === "target" || p[k].trim()),
    )
  );
}
