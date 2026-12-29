export const scenes = {
  studio: "Studio reshoot",
  violet: "Violet matte reshoot",
  marble: "Sunlit marble",
  cafe: "Window café",
  sand: "Desert stone",
  night: "Midnight stage",
};
export const isReshoot = (scene) => scene === "studio" || scene === "violet";
export function recommend(category = "", name = "") {
  const tag = name.toLowerCase();
  if (/matcha|green tea|말차|녹차/.test(tag)) return "Matcha";
  if (/serum|perfume|향수|세럼/.test(tag)) return "Atelier";
  if (/coffee|latte|커피|라떼/.test(tag)) return "Sorbet";
  if (/tumbler|텀블러/.test(tag)) return "Studio";
  return (
    {
      Beauty: "Atelier",
      Fashion: "Muse",
      Tech: "Pulse",
      "Food & drink": "Matcha",
      Pets: "Sorbet",
      Interiors: "Muse",
    }[category] || "Studio"
  );
}
