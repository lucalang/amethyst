import * as codes from "historical/lib/secret-codes";
import { ApiError, handleDemoApi, readDemoState, writeDemoState } from "./focus-api";

/**
 * The Vault's redeem API for demos. A demo holds no codes, so every code the commit's own rules
 * accept answers exactly as an unknown code did in `redeem_secret_code` / `redeem_vault_code`,
 * including tries left and the 5-per-15-minutes / 20-per-day pause, which never changed.
 */
const MINUTE = 60_000;

function acceptsCode(input: string) {
  if (codes.typedCodeHashes) return codes.typedCodeHashes(input) !== null;
  return codes.normalizeCode?.(input) != null;
}

handleDemoApi(({ url, method, body }) => {
  if (url.pathname !== "/api/vault/redeem") return undefined;
  if (method === "GET") return { finds: [] };
  if (method !== "POST") return undefined;
  if (typeof body.code !== "string" || body.code.length > 200 || !acceptsCode(body.code)) {
    throw new ApiError(codes.CODE_RULES ?? "Codes are 4 to 40 letters and numbers.", 422, "invalid_code");
  }
  const now = Date.now();
  const failures = readDemoState<number[]>("vault-tries", []).filter((at) => at > now - 24 * 60 * MINUTE).sort((a, b) => b - a);
  const recent = failures.filter((at) => at > now - 15 * MINUTE).length;
  if (recent >= 5 || failures.length >= 20) {
    const retry = Math.max(recent >= 5 ? failures[4] + 15 * MINUTE : 0, failures.length >= 20 ? failures[19] + 24 * 60 * MINUTE : 0);
    throw new ApiError(`Too many tries. The vault will listen again in about ${Math.max(1, Math.ceil((retry - now) / MINUTE))} minute(s).`, 429, "rate_limited");
  }
  writeDemoState("vault-tries", [now, ...failures]);
  return { status: "unknown", triesLeft: Math.max(0, Math.min(4 - recent, 19 - failures.length)) };
});
