import type { RpcParams } from "./device";

export type RecordLike = Record<string, unknown>;

export function isRecord(value: unknown): value is RecordLike {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isObjectPlain(value: unknown): value is RecordLike {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseJsonRpcParams(args: unknown[]): RpcParams {
  if (args.length === 0) {
    return [];
  }
  if (args.length === 1) {
    return args[0] as RpcParams;
  }
  return args as RpcParams;
}

export function parseWindowSize(result: unknown): [number, number] | null {
  if (Array.isArray(result) && result.length >= 2 && typeof result[0] === "number" && typeof result[1] === "number") {
    return [result[0], result[1]];
  }
  if (!isRecord(result)) {
    return null;
  }
  if (typeof result.width === "number" && typeof result.height === "number") {
    return [result.width, result.height];
  }
  return null;
}

export function normalizeTimeout(raw: unknown, fallbackMs: number): number {
  if (typeof raw !== "number" || Number.isNaN(raw)) {
    return fallbackMs;
  }
  return raw <= 60 ? raw * 1000 : raw;
}

export function encodeTextToBase64(text: string): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g: any = globalThis as any;
  if (typeof g.Buffer !== "undefined") {
    return g.Buffer.from(text, "utf-8").toString("base64");
  }
  if (typeof g.btoa !== "undefined") {
    return g.btoa(unescape(encodeURIComponent(text)));
  }
  return text;
}

export function quoteShellArg(arg: string): string {
  if (/^[A-Za-z0-9._\/-]+$/.test(arg)) {
    return arg;
  }
  return `'${String(arg).replace(/'/g, "'\"'\"'")}'`;
}

export const DEPRECATED_SETTINGS: RecordLike = {
  click_after_delay: "Use operation_delay instead",
  click_before_delay: "Use operation_delay instead",
  post_delay: "",
  uiautomator_runtest_app_background: "",
};
