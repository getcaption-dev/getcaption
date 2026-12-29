export const latin = {
  montserrat: ["Montserrat", "Modern", "pretendard"],
  "playfair-display": ["Playfair Display", "Editorial", "nanum-myeongjo"],
  anton: ["Anton", "Impact", "black-han-sans"],
  "bebas-neue": ["Bebas Neue", "Sport", "do-hyeon"],
  "dancing-script": ["Dancing Script", "Signature", "gaegu"],
  fredoka: ["Fredoka", "Playful", "jua"],
  "cormorant-garamond": [
    "Cormorant Garamond",
    "Luxury italic",
    "nanum-myeongjo",
  ],
  orbitron: ["Orbitron", "Tech", "gugi"],
  "dm-sans": ["DM Sans", "Minimal", "pretendard"],
  lobster: ["Lobster", "Retro", "dongle"],
};
export const korean = {
  pretendard: "프리텐다드",
  "nanum-myeongjo": "나눔명조",
  "black-han-sans": "검은고딕",
  "do-hyeon": "도현",
  gaegu: "개구쟁이",
  jua: "주아",
  gugi: "구기",
  dongle: "동글",
};
export function pairing({ en = "montserrat", ko = "auto" } = {}) {
  const key = ko === "auto" ? latin[en][2] : ko;
  return { en, key, family: "gc-" + en + ",gc-" + key + ",P,sans-serif" };
}
export function displayFont(typeface, size) {
  return "400 " + size + "px " + pairing(typeface).family;
}
export async function prepareFonts(typeface) {
  const { en, key } = pairing(typeface);
  await Promise.all(
    [
      "400 40px gc-" + en,
      "400 40px gc-" + key,
      "700 40px P",
      "600 40px P",
      "400 40px P",
    ].map((face) => document.fonts.load(face, "Aa한글")),
  );
}
