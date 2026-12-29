import ToolLanguages from "./ToolLanguages";
import { directory } from "../lib/tool-directory.mjs";
import { ArrowUpRight } from "lucide-react";
export default function ToolLinks({ current }) {
  if (typeof location !== "undefined" && location.protocol === "file:")
    return null;
  return (
    <>
      <section className="sellerLinks" aria-label="Seller tools">
        <h2>
          {current
            ? "More tools for your store"
            : "Free tools for online sellers"}
        </h2>
        <div>
          {Object.entries(directory)
            .filter(([slug]) => slug !== current)
            .map(([slug, title]) => (
              <a key={slug} href={"/" + slug}>
                {title}
                <ArrowUpRight size={15} />
              </a>
            ))}
        </div>
      </section>
      {!current && <ToolLanguages home />}
    </>
  );
}
