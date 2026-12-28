import NextAuth from "next-auth";
import { authOptions, authReady } from "../../../lib/auth";

export default function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (!authReady()) {
    if (req.query.nextauth?.[0] === "session") return res.json({});
    return res.status(503).json({ error: "현재 로그인을 사용할 수 없습니다." });
  }
  return NextAuth(req, res, authOptions);
}
