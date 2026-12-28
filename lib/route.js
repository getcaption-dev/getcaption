import { getServerSession } from "next-auth/next";
import { authOptions, authReady } from "./auth";
import { handle } from "./gate.mjs";

export function route(mode) {
  return (req, res) =>
    handle(mode, req, res, async () =>
      authReady() ? getServerSession(req, res, authOptions) : null,
    );
}
