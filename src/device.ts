import { DeviceWatchContext, DeviceXPathEntry, DeviceWatcher } from "./device-watchers";
import { DeviceImagePlugin } from "./device-image";
import { DeviceScreenrecordPlugin } from "./device-screenrecord";
import {
  DEPRECATED_SETTINGS,
  encodeTextToBase64,
  isObjectPlain,
  isRecord,
  normalizeTimeout,
  parseJsonRpcParams,
  parseWindowSize,
  quoteShellArg,
} from "./device-utils";

export type JsonRpcId = number | string;
export type RpcParams = unknown[] | Record<string, unknown>;
export type ShellCommand = string | string[];

export interface Selector {
  text?: string;
  textContains?: string;
  textStartsWith?: string;
  textMatches?: string;
  description?: string;
  descriptionContains?: string;
  descriptionMatches?: string;
  descriptionStartsWith?: string;
  className?: string;
  classNameMatches?: string;
  packageName?: string;
  packageNameMatches?: string;
  resourceId?: string;
  resourceIdMatches?: string;
  index?: number;
  instance?: number;
  checkable?: boolean;
  checked?: boolean;
  clickable?: boolean;
  longClickable?: boolean;
  scrollable?: boolean;
  enabled?: boolean;
  focused?: boolean;
  focusable?: boolean;
  selected?: boolean;
  mask?: number;
}

export interface DeviceInfo {
  displayRotation?: number;
  displayWidth?: number;
  displayHeight?: number;
  screenOn?: boolean;
  [key: string]: unknown;
}

export interface ShellCommandResult {
  output: string;
  exitCode: number;
  returnCode?: number;
  stdout?: string;
  stderr?: string;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface DeviceOptions {
  rpcUrl?: string;
  defaultTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface AppInfo {
  versionName: string;
  versionCode: number;
}

export interface InputTextOptions {
  timeoutMs?: number;
}

export interface JsonRpcCallOptions {
  timeoutMs?: number;
}

export type SwipeDirection = "left" | "right" | "up" | "down";

export type ToastMessage = string | null;

export interface WatcherCallbackPayload {
  d: Device;
  selector: DeviceXPathMatch | null;
  source?: string;
}

export type WatcherCallback = (ctx: WatcherCallbackPayload) => void | Promise<void>;

export interface WatchContext {
  started: boolean;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  close: () => Promise<void>;
  wait_stable: (seconds?: number, timeout?: number) => Promise<boolean>;
  when: (xpath: string) => WatchContext;
  call: (fn: WatcherCallback) => void;
  click: () => void;
}

export interface XPathMatch {
  xpath: string;
  raw: string;
}

export interface DeviceXPathMatch {
  xpath: string;
  raw: string;
  selector: XPathSelector;
  get_text: () => Promise<string | null>;
  click: () => Promise<boolean>;
  long_click: () => Promise<boolean>;
  screenshot: () => Promise<string | null>;
}

export interface XPathSelector {
  xpath: string;
  exists: () => Promise<boolean>;
  get: (timeout?: number) => Promise<DeviceXPathMatch>;
  get_last_match: () => DeviceXPathMatch | null;
  get_text: () => Promise<string | null>;
  set_text: (text: string) => Promise<boolean>;
  wait: (timeout?: number) => Promise<boolean>;
  match: () => Promise<DeviceXPathMatch | null>;
  wait_gone: (timeout?: number) => Promise<boolean>;
  click_nowait: () => Promise<boolean>;
  click: (timeout?: number) => Promise<boolean>;
  click_exists: (timeout?: number) => Promise<boolean>;
  long_click: () => Promise<boolean>;
  screenshot: () => Promise<string | null>;
  all: (source?: string) => Promise<DeviceXPathMatch[]>;
  fallback: (func?: WatcherCallback, ...args: unknown[]) => XPathSelector;
}

export interface XPathWatcher {
  when: (xpath?: string) => XPathWatcher;
  call: (fn: WatcherCallback) => void;
  click: () => void;
  press: (key: string) => void;
}

export interface XPathEntry {
  (xpath: string, source?: string): XPathSelector;
  global_set: (key: string, value: unknown) => void;
  implicitly_wait: (timeout: number) => void;
  wait_timeout: number;
  _watcher: Watcher;
  get_page_source: () => Promise<string>;
  match: (xpath: string, source?: string) => Promise<boolean>;
  when: (xquery: string) => XPathWatcher;
  run_watchers: (source?: string) => Promise<boolean>;
  watch_background: (interval?: number) => Promise<void>;
  watch_stop: () => Promise<void>;
  watch_clear: () => Promise<void>;
  sleep_watch: (seconds: number) => Promise<void>;
  click: (xpath: string, timeout?: number) => Promise<boolean>;
  scroll_to: (xpath: string, direction?: SwipeDirection, max_swipes?: number) => Promise<DeviceXPathMatch | null>;
}

export interface ImagePlugin {
  send_click: (x: number, y: number) => Promise<boolean>;
  getpixel: (x: number, y: number) => Promise<[number, number, number]>;
  match: (imdata: unknown) => Promise<{ similarity: number; point: [number, number] }>;
  wait: (imdata: unknown, timeout?: number, threshold?: number) => Promise<{ similarity: number; point: [number, number] } | null>;
  click: (imdata: unknown, timeout?: number, threshold?: number) => Promise<boolean>;
}

export interface ScreenrecordController {
  start: (filename: string, fps?: number) => Promise<void>;
  stop: () => Promise<boolean>;
  readonly running: boolean;
  call: (filename: string, fps?: number) => Promise<ScreenrecordController>;
}

export interface Watcher {
  start: () => Promise<void>;
  startWithInterval: (interval: number) => Promise<void>;
  stop: () => Promise<void>;
  reset: () => Promise<void>;
  run: (source?: string) => Promise<boolean>;
  remove: (name?: string) => void;
  when: (xpath?: string) => XPathWatcher;
  call: (name: string) => XPathWatcher;
  running: boolean;
  triggering: boolean;
}

interface TouchController {
  down: (x: number, y: number) => TouchController;
  move: (x: number, y: number) => TouchController;
  up: (x: number, y: number) => TouchController;
  sleep: (seconds: number) => Promise<TouchController>;
}

const INPUT_IME_ID = "com.github.uiautomator/.AdbKeyboard";
const BROADCAST_RESULT_OK = -1;

export class DeviceElementImage {
  private readonly _buffer: Buffer;

  constructor(buffer: Buffer) {
    this._buffer = buffer;
  }

  async save(path: string): Promise<void> {
    const fs = await import("node:fs/promises");
    await fs.writeFile(path, this._buffer);
  }

  toBuffer(): Buffer {
    return Buffer.from(this._buffer);
  }

  toBase64(): string {
    return this._buffer.toString("base64");
  }
}

export class DeviceSelectorFacade {
  private readonly _device: Device;
  private readonly _selector: Selector | string;
  private readonly _relative?: {
    direction: "right" | "left" | "up" | "down";
    anchor: Selector | string;
    target: Selector | string;
  };

  constructor(
    device: Device,
    selector: Selector | string,
    relative?: {
      direction: "right" | "left" | "up" | "down";
      anchor: Selector | string;
      target: Selector | string;
    }
  ) {
    this._device = device;
    this._selector = selector;
    this._relative = relative;
  }

  private _resolveTimeoutSeconds(timeout?: number): number {
    if (typeof timeout === "number" && Number.isFinite(timeout)) {
      return Math.max(0, timeout);
    }
    const waitTimeout = this._device.wait_timeout;
    return typeof waitTimeout === "number" && Number.isFinite(waitTimeout) ? Math.max(0, waitTimeout) : 20;
  }

  private _toTimeoutMs(timeout?: number): number {
    return Math.round(this._resolveTimeoutSeconds(timeout) * 1000);
  }

  private _xpathQuote(text: string): string {
    if (!text.includes("'")) {
      return `'${text}'`;
    }
    if (!text.includes("\"")) {
      return `"${text}"`;
    }
    const parts = text.split("'").map((part) => `'${part}'`);
    return `concat(${parts.join(", \"'\", ")})`;
  }

  private _selectorToXPath(selector: Selector | string): string | null {
    if (typeof selector === "string") {
      return selector;
    }
    const conditions: string[] = [];
    if (typeof selector.text === "string") conditions.push(`@text=${this._xpathQuote(selector.text)}`);
    if (typeof selector.textContains === "string") conditions.push(`contains(@text, ${this._xpathQuote(selector.textContains)})`);
    if (typeof selector.textStartsWith === "string") conditions.push(`starts-with(@text, ${this._xpathQuote(selector.textStartsWith)})`);
    if (typeof selector.description === "string") conditions.push(`@content-desc=${this._xpathQuote(selector.description)}`);
    if (typeof selector.descriptionContains === "string") conditions.push(`contains(@content-desc, ${this._xpathQuote(selector.descriptionContains)})`);
    if (typeof selector.descriptionStartsWith === "string") conditions.push(`starts-with(@content-desc, ${this._xpathQuote(selector.descriptionStartsWith)})`);
    if (typeof selector.className === "string") conditions.push(`@class=${this._xpathQuote(selector.className)}`);
    if (typeof selector.packageName === "string") conditions.push(`@package=${this._xpathQuote(selector.packageName)}`);
    if (typeof selector.resourceId === "string") conditions.push(`@resource-id=${this._xpathQuote(selector.resourceId)}`);
    if (typeof selector.clickable === "boolean") conditions.push(`@clickable=${this._xpathQuote(String(selector.clickable))}`);
    if (typeof selector.enabled === "boolean") conditions.push(`@enabled=${this._xpathQuote(String(selector.enabled))}`);
    if (typeof selector.focusable === "boolean") conditions.push(`@focusable=${this._xpathQuote(String(selector.focusable))}`);
    if (typeof selector.focused === "boolean") conditions.push(`@focused=${this._xpathQuote(String(selector.focused))}`);
    if (typeof selector.selected === "boolean") conditions.push(`@selected=${this._xpathQuote(String(selector.selected))}`);
    if (typeof selector.checked === "boolean") conditions.push(`@checked=${this._xpathQuote(String(selector.checked))}`);
    if (typeof selector.checkable === "boolean") conditions.push(`@checkable=${this._xpathQuote(String(selector.checkable))}`);
    if (typeof selector.longClickable === "boolean") conditions.push(`@long-clickable=${this._xpathQuote(String(selector.longClickable))}`);
    if (typeof selector.scrollable === "boolean") conditions.push(`@scrollable=${this._xpathQuote(String(selector.scrollable))}`);
    if (typeof selector.index === "number") conditions.push(`@index=${this._xpathQuote(String(selector.index))}`);

    const base = conditions.length ? `//*[${conditions.join(" and ")}]` : "//*";
    if (typeof selector.instance === "number" && Number.isFinite(selector.instance) && selector.instance >= 0) {
      return `(${base})[${Math.floor(selector.instance) + 1}]`;
    }
    return base;
  }

  private _boundsFromRaw(raw: string): [number, number, number, number] | null {
    const m = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(raw);
    if (!m) {
      return null;
    }
    return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  }

  private _cloneSelectorWithInstance(selector: Selector | string, instance: number): Selector | string {
    if (typeof selector === "string") {
      return selector;
    }
    return {
      ...selector,
      instance,
    };
  }

  private _getBounds(obj: unknown): { left: number; top: number; right: number; bottom: number } | null {
    if (!isRecord(obj)) return null;
    const vb = isRecord(obj.visibleBounds) ? obj.visibleBounds : null;
    const b = vb ?? (isRecord(obj.bounds) ? obj.bounds : null);
    if (!b) return null;
    const left = typeof b.left === "number" ? b.left : null;
    const top = typeof b.top === "number" ? b.top : null;
    const right = typeof b.right === "number" ? b.right : null;
    const bottom = typeof b.bottom === "number" ? b.bottom : null;
    if (left == null || top == null || right == null || bottom == null) return null;
    return { left, top, right, bottom };
  }

  private _intersect(
    r1: { left: number; top: number; right: number; bottom: number },
    r2: { left: number; top: number; right: number; bottom: number }
  ): { left: number; top: number; right: number; bottom: number } {
    return {
      left: Math.max(r1.left, r2.left),
      top: Math.max(r1.top, r2.top),
      right: Math.min(r1.right, r2.right),
      bottom: Math.min(r1.bottom, r2.bottom),
    };
  }

  private _distance(
    direction: "right" | "left" | "up" | "down",
    anchor: { left: number; top: number; right: number; bottom: number },
    cand: { left: number; top: number; right: number; bottom: number }
  ): number {
    const overlap = this._intersect(anchor, cand);
    if (direction === "right") {
      return overlap.top < overlap.bottom ? cand.left - anchor.right : -1;
    }
    if (direction === "left") {
      return overlap.top < overlap.bottom ? anchor.left - cand.right : -1;
    }
    if (direction === "up") {
      return overlap.left < overlap.right ? anchor.top - cand.bottom : -1;
    }
    return overlap.left < overlap.right ? cand.top - anchor.bottom : -1;
  }

  private async _resolveRelativeSelector(): Promise<Selector | string | null> {
    if (!this._relative) {
      return this._selector;
    }

    const anchorInfo = await this._device.jsonrpc_call<unknown>("objInfo", [this._relative.anchor], 10).catch(() => null);
    const anchorBounds = this._getBounds(anchorInfo);
    if (!anchorBounds) {
      return null;
    }

    const infoList = await this._device
      .jsonrpc_call<unknown>("objInfoOfAllInstances", [this._relative.target], 10)
      .catch(() => []);
    const list = Array.isArray(infoList) ? infoList : [];
    let minDist = -1;
    let foundIndex = -1;

    for (let index = 0; index < list.length; index += 1) {
      const itemBounds = this._getBounds(list[index]);
      if (!itemBounds) {
        continue;
      }
      const dist = this._distance(this._relative.direction, anchorBounds, itemBounds);
      if (dist >= 0 && (minDist < 0 || dist < minDist)) {
        minDist = dist;
        foundIndex = index;
      }
    }

    if (foundIndex < 0) {
      return null;
    }
    return this._cloneSelectorWithInstance(this._relative.target, foundIndex);
  }

  private async _resolveSelector(): Promise<Selector | string | null> {
    if (!this._relative) {
      return this._selector;
    }
    return this._resolveRelativeSelector();
  }

  private async _waitResolvedSelector(timeout?: number): Promise<Selector | string | null> {
    const timeoutSec = this._resolveTimeoutSeconds(timeout);
    const deadline = Date.now() + timeoutSec * 1000;
    while (Date.now() <= deadline) {
      const resolved = await this._resolveSelector();
      if (resolved) {
        return resolved;
      }
      await this._device.sleep(0.2);
    }
    return null;
  }

  async exists(timeout = 0): Promise<boolean> {
    if (timeout > 0) {
      return this.wait(timeout);
    }
    const resolved = await this._resolveSelector();
    if (!resolved) {
      return false;
    }
    const xpathQuery = this._selectorToXPath(resolved);
    if (xpathQuery) {
      return this._device.xpath(xpathQuery).exists();
    }
    return this._device.exists(resolved);
  }

  async wait(timeout?: number): Promise<boolean> {
    const resolved = await this._waitResolvedSelector(timeout);
    if (!resolved) {
      return false;
    }
    const xpathQuery = this._selectorToXPath(resolved);
    if (xpathQuery) {
      return this._device.xpath(xpathQuery).wait(this._resolveTimeoutSeconds(timeout));
    }
    return this._device.waitForExists(resolved, this._toTimeoutMs(timeout));
  }

  async wait_gone(timeout?: number): Promise<boolean> {
    const timeoutSec = this._resolveTimeoutSeconds(timeout);
    const deadline = Date.now() + timeoutSec * 1000;
    while (Date.now() <= deadline) {
      const resolved = await this._resolveSelector();
      if (!resolved) {
        return true;
      }
      const xpathQuery = this._selectorToXPath(resolved);
      if (xpathQuery) {
        const exists = await this._device.xpath(xpathQuery).exists();
        if (!exists) {
          return true;
        }
        await this._device.sleep(0.2);
        continue;
      }
      const exists = await this._device.exists(resolved).catch(() => false);
      if (!exists) {
        return true;
      }
      await this._device.sleep(0.2);
    }
    return false;
  }

  async click(timeout?: number): Promise<boolean> {
    const resolved = await this._waitResolvedSelector(timeout);
    if (!resolved) {
      return false;
    }
    const xpathQuery = this._selectorToXPath(resolved);
    if (xpathQuery) {
      return this._device.xpath(xpathQuery).click(this._resolveTimeoutSeconds(timeout));
    }
    const ok = await this._device.waitForExists(resolved, this._toTimeoutMs(timeout));
    if (!ok) {
      return false;
    }
    return this._device.click(resolved);
  }

  async click_exists(timeout?: number): Promise<boolean> {
    return this.click(timeout);
  }

  async set_text(text: string, timeout?: number): Promise<boolean> {
    const resolved = await this._waitResolvedSelector(timeout);
    if (!resolved) {
      return false;
    }
    const xpathQuery = this._selectorToXPath(resolved);
    if (xpathQuery) {
      if (!text) {
        return this._device.xpath(xpathQuery).set_text("");
      }
      return this._device.xpath(xpathQuery).set_text(text);
    }
    const ok = await this._device.waitForExists(resolved, this._toTimeoutMs(timeout));
    if (!ok) return false;
    if (!text) {
      await this._device.clearTextField(resolved);
      return true;
    }
    return this._device.setText(resolved, text);
  }

  async get_text(timeout?: number): Promise<string | null> {
    const resolved = await this._waitResolvedSelector(timeout);
    if (!resolved) {
      return null;
    }
    const xpathQuery = this._selectorToXPath(resolved);
    if (xpathQuery) {
      const ok = await this._device.xpath(xpathQuery).wait(this._resolveTimeoutSeconds(timeout));
      if (!ok) {
        return null;
      }
      return this._device.xpath(xpathQuery).get_text();
    }
    const ok = await this._device.waitForExists(resolved, this._toTimeoutMs(timeout));
    if (!ok) return null;
    try {
      return await this._device.getText(resolved);
    } catch {
      return null;
    }
  }

  async clear_text(timeout?: number): Promise<boolean> {
    const resolved = await this._waitResolvedSelector(timeout);
    if (!resolved) {
      return false;
    }
    const xpathQuery = this._selectorToXPath(resolved);
    if (xpathQuery) {
      return this._device.xpath(xpathQuery).set_text("");
    }
    const ok = await this._device.waitForExists(resolved, this._toTimeoutMs(timeout));
    if (!ok) return false;
    await this._device.clearTextField(resolved);
    return true;
  }

  right(selectorOrObj: Selector | string): DeviceSelectorFacade {
    return new DeviceSelectorFacade(this._device, selectorOrObj, {
      direction: "right",
      anchor: this._selector,
      target: selectorOrObj,
    });
  }

  left(selectorOrObj: Selector | string): DeviceSelectorFacade {
    return new DeviceSelectorFacade(this._device, selectorOrObj, {
      direction: "left",
      anchor: this._selector,
      target: selectorOrObj,
    });
  }

  up(selectorOrObj: Selector | string): DeviceSelectorFacade {
    return new DeviceSelectorFacade(this._device, selectorOrObj, {
      direction: "up",
      anchor: this._selector,
      target: selectorOrObj,
    });
  }

  down(selectorOrObj: Selector | string): DeviceSelectorFacade {
    return new DeviceSelectorFacade(this._device, selectorOrObj, {
      direction: "down",
      anchor: this._selector,
      target: selectorOrObj,
    });
  }

  instance(index: number): DeviceSelectorFacade {
    return new DeviceSelectorFacade(this._device, this._cloneSelectorWithInstance(this._selector, index), this._relative);
  }

  at(index: number): DeviceSelectorFacade {
    return this.instance(index);
  }

  async count(): Promise<number> {
    const resolved = await this._resolveSelector();
    if (!resolved) {
      return 0;
    }
    const xpathQuery = this._selectorToXPath(resolved);
    if (xpathQuery) {
      return (await this._device.xpath(xpathQuery).all()).length;
    }
    if (this._relative) {
      return (await this._device.exists(resolved)) ? 1 : 0;
    }
    try {
      const value = await this._device.jsonrpc_call<number>("count", [resolved], 10);
      return typeof value === "number" ? value : 0;
    } catch {
      return 0;
    }
  }

  async bounds(timeout?: number): Promise<[number, number, number, number] | null> {
    const resolved = await this._waitResolvedSelector(timeout);
    if (!resolved) {
      return null;
    }
    const xpathQuery = this._selectorToXPath(resolved);
    if (xpathQuery) {
      const matched = await this._device.xpath(xpathQuery).match();
      if (!matched) {
        return null;
      }
      return this._boundsFromRaw(matched.raw);
    }
    const info = await this._device.jsonrpc_call<unknown>("objInfo", [resolved], 10).catch(() => null);
    const b = this._getBounds(info);
    if (!b) {
      return null;
    }
    return [b.left, b.top, b.right, b.bottom];
  }

  async center(offset: [number, number] = [0.5, 0.5], timeout?: number): Promise<[number, number] | null> {
    const b = await this.bounds(timeout);
    if (!b) {
      return null;
    }
    const [lx, ly, rx, ry] = b;
    const xoff = Number.isFinite(offset[0]) ? offset[0] : 0.5;
    const yoff = Number.isFinite(offset[1]) ? offset[1] : 0.5;
    const width = rx - lx;
    const height = ry - ly;
    const x = Math.round(lx + width * xoff);
    const y = Math.round(ly + height * yoff);
    return [x, y];
  }

  async screenshot(timeout?: number): Promise<DeviceElementImage | null> {
    const b = await this.bounds(timeout);
    if (!b) {
      return null;
    }
    const raw = await this._device.screenshot("raw");
    if (!raw) {
      return null;
    }

    const fullBuffer = Buffer.from(raw, "base64");
    try {
      // jpeg-js is pure JS and avoids native build dependencies.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const jpeg = require("jpeg-js") as {
        decode: (data: Buffer, opts?: { useTArray?: boolean }) => { data: Uint8Array; width: number; height: number };
        encode: (img: { data: Uint8Array; width: number; height: number }, quality?: number) => { data: Uint8Array };
      };
      const decoded = jpeg.decode(fullBuffer, { useTArray: true });
      const [left, top, right, bottom] = b;
      const x0 = Math.max(0, Math.min(decoded.width - 1, left));
      const y0 = Math.max(0, Math.min(decoded.height - 1, top));
      const x1 = Math.max(0, Math.min(decoded.width, right));
      const y1 = Math.max(0, Math.min(decoded.height, bottom));
      const cw = Math.max(1, x1 - x0);
      const ch = Math.max(1, y1 - y0);
      const cropped = new Uint8Array(cw * ch * 4);
      for (let row = 0; row < ch; row += 1) {
        const srcStart = ((y0 + row) * decoded.width + x0) * 4;
        const srcEnd = srcStart + cw * 4;
        const dstStart = row * cw * 4;
        cropped.set(decoded.data.slice(srcStart, srcEnd), dstStart);
      }
      const encoded = jpeg.encode({ data: cropped, width: cw, height: ch }, 90);
      return new DeviceElementImage(Buffer.from(encoded.data));
    } catch {
      return new DeviceElementImage(fullBuffer);
    }
  }
}

export class RpcError extends Error {
  public readonly rpcError: JsonRpcError;

  constructor(method: string, rpcError: JsonRpcError) {
    super(`${method} failed: ${rpcError.code} ${rpcError.message}`);
    this.name = "RpcError";
    this.rpcError = rpcError;
  }
}

class RpcTimeoutError extends Error {
  constructor(method: string, ms: number) {
    super(`${method} timeout after ${ms}ms`);
    this.name = "RpcTimeoutError";
  }
}

interface SettingsData {
  wait_timeout: number;
  xpath_debug: boolean;
  operation_delay: [number, number];
  operation_delay_methods: string[];
  fallback_to_blank_screenshot: boolean;
  max_depth: number;
  post_delay?: number;
}

export class Device {
  private static readonly DEFAULT_RPC_URL = "http://127.0.0.1:9008/jsonrpc/0";
  private static readonly ORIENTATION_MAP: Record<string, string> = {
    natural: "natural",
    n: "natural",
    left: "left",
    l: "left",
    right: "right",
    r: "right",
    upsidedown: "upsidedown",
    u: "upsidedown",
  };
  private static readonly SETTINGS_DEFAULTS: SettingsData = {
    wait_timeout: 20.0,
    xpath_debug: false,
    operation_delay: [0, 0],
    operation_delay_methods: ["click", "swipe"],
    fallback_to_blank_screenshot: false,
    max_depth: 50,
  };

  private nextId = 1;
  protected readonly rpcUrl: string;
  protected readonly defaultTimeoutMs: number;
  protected readonly fetchImpl: typeof fetch;
  private readonly _settingsData: Record<string, unknown> = {
    ...Device.SETTINGS_DEFAULTS,
  };
  private _windowSizeCache?: [number, number];
  private _windowSizePromise?: Promise<[number, number]>;
  private _defaultCallTimeoutMs: number;
  private _watchContext?: DeviceWatchContext;
  private _watcher?: DeviceWatcher;
  private _xpath?: XPathEntry;
  private _image?: ImagePlugin;
  private _screenrecord?: ScreenrecordController;

  public readonly jsonrpc: Record<string, (...args: unknown[]) => Promise<unknown>>;
  public readonly settings: Record<string, unknown>;

  constructor(opts: DeviceOptions = {}) {
    this.rpcUrl = opts.rpcUrl ?? Device.DEFAULT_RPC_URL;
    this.defaultTimeoutMs = opts.defaultTimeoutMs ?? 30_000;
    this._defaultCallTimeoutMs = this.defaultTimeoutMs;
    this.fetchImpl = opts.fetchImpl ?? fetch;

    this.jsonrpc = new Proxy(
      {},
      {
        get: (_target, prop) => {
          if (typeof prop !== "string") {
            return undefined;
          }
          return (...args: unknown[]) => {
            let timeoutMs = this._defaultCallTimeoutMs;
            const parsedArgs = [...args];

            if (parsedArgs.length > 0) {
              const last = parsedArgs[parsedArgs.length - 1];
              if (isObjectPlain(last) && "http_timeout" in last) {
                const raw = (last as { http_timeout?: unknown }).http_timeout;
                timeoutMs = normalizeTimeout(raw, this._defaultCallTimeoutMs);
                if (parsedArgs.length === 1) {
                  const safeParams = { ...(last as Record<string, unknown>) };
                  delete safeParams.http_timeout;
                  return this.call(prop, safeParams, timeoutMs);
                }
                const safeParams = { ...(last as Record<string, unknown>) };
                delete safeParams.http_timeout;
                parsedArgs.pop();
                parsedArgs.push(safeParams);
              }
            }

            const params = parseJsonRpcParams(parsedArgs);
            return this.call(prop, params, timeoutMs);
          };
        },
      }
    );

    this.settings = new Proxy(
      {},
      {
        get: (_target, prop) => {
          if (typeof prop !== "string") {
            return undefined;
          }
          return this._getSetting(prop);
        },
        set: (_target, prop, value) => {
          if (typeof prop !== "string") {
            return false;
          }
          this._setSetting(prop, value);
          return true;
        },
      }
    );
  }

  // --- base ---
  async ping(): Promise<string> {
    return this.call<string>("ping", []);
  }

  async info(): Promise<DeviceInfo> {
    return this.call<DeviceInfo>("deviceInfo", {});
  }

  async device_info(): Promise<{ serial?: string; sdk: number | null; version: number | null; brand?: string; model?: string; arch?: string }> {
    const props = await Promise.all([
      this.shell("getprop ro.serialno").then((r) => r.output.trim()),
      this.shell("getprop ro.build.version.sdk").then((r) => r.output.trim()),
      this.shell("getprop ro.build.version.release").then((r) => r.output.trim()),
      this.shell("getprop ro.product.brand").then((r) => r.output.trim()),
      this.shell("getprop ro.product.model").then((r) => r.output.trim()),
      this.shell("getprop ro.product.cpu.abi").then((r) => r.output.trim()),
    ]);

    const parseNumber = (value: string): number | null => (value && /^\d+$/.test(value) ? Number(value) : null);
    return {
      serial: props[0] || undefined,
      sdk: parseNumber(props[1]),
      version: parseNumber(props[2]),
      brand: props[3] || undefined,
      model: props[4] || undefined,
      arch: props[5] || undefined,
    };
  }

  async wlan_ip(): Promise<string | null> {
    const out = await this.shell("ip -o -4 addr show wlan0").catch(() => null);
    if (!out) {
      return null;
    }
    const m = /inet\s+(\d+\.\d+\.\d+\.\d+)/.exec(out.output);
    return m ? m[1] : null;
  }

  async shell(cmd: string | string[], timeoutMs = 60_000): Promise<ShellCommandResult> {
    const command = this.shellCommandString(cmd);
    const result = await this.call<unknown>("executeShellCommand", [command, timeoutMs], timeoutMs + 5_000);
    if (!isRecord(result)) {
      return { output: String(result ?? ""), exitCode: 0 };
    }
    const output = typeof result.output === "string" ? result.output : typeof result.stdout === "string" ? result.stdout : "";
    const exitCode = typeof result.exitCode === "number" ? result.exitCode : typeof result.returnCode === "number" ? result.returnCode : 0;
    return {
      output,
      exitCode,
      returnCode: exitCode,
      stdout: typeof result.stdout === "string" ? result.stdout : output,
      stderr: typeof result.stderr === "string" ? result.stderr : "",
    };
  }

  sleep(seconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, Math.max(0, seconds) * 1000));
  }

  reset_uiautomator(): Promise<ShellCommandResult> {
    return this.shell(["am", "force-stop", "com.github.uiautomator"]);
  }

  async push(src: string, dst: string, _mode: number = 0o644): Promise<ShellCommandResult> {
    const fallbackMessage = "push() is not supported by uiautomator2.jsonrpc-only client";
    try {
      const localBase64 = await this._readLocalFileAsBase64(src);
      if (localBase64) {
        const tmp = `/data/local/tmp/.u2_push_${Date.now()}.b64`;
        const writeTmp = await this.shell(`cat <<'EOF' > ${quoteShellArg(tmp)}\n${localBase64}\nEOF`);
        let decode = await this.shell(["sh", "-c", `base64 -d ${quoteShellArg(tmp)} > ${quoteShellArg(dst)} && rm -f ${quoteShellArg(tmp)}`]);
        if (decode.exitCode !== 0) {
          const py = `python - <<'PY'\nimport base64\nfrom pathlib import Path\n\nb = Path(\"${tmp}\").read_bytes()\nPath(\"${dst}\").write_bytes(base64.b64decode(b))\nPath(\"${tmp}\").unlink(missing_ok=True)\nPY`;
          decode = await this.shell(py);
        }
        const out = [
          writeTmp.output.trim(),
          decode.output.trim(),
        ].filter(Boolean).join("\n") || fallbackMessage;
        return {
          output: out,
          exitCode: decode.exitCode || writeTmp.exitCode || 0,
          returnCode: decode.exitCode || writeTmp.exitCode || 0,
          stdout: decode.stdout || out,
          stderr: decode.stderr || "",
        };
      }
      throw new Error(fallbackMessage);
    } catch (err) {
      if (err instanceof Error) {
        throw new Error(`${fallbackMessage}: ${err.message}`);
      }
      throw new Error(fallbackMessage);
    }
  }

  async pull(_src: string, _dst: string): Promise<ShellCommandResult> {
    throw new Error("pull() is not supported by uiautomator2.jsonrpc-only client");
  }

  // --- basic u2 operations ---
  async dumpWindowHierarchy(compressed = false, maxDepth = 30): Promise<string> {
    return this.call<string>("dumpWindowHierarchy", [compressed, maxDepth]);
  }

  async dump_hierarchy(compressed = false, pretty = false, max_depth: number | null = null): Promise<string> {
    const targetDepth = max_depth ?? this._maxDepth();
    const raw = await this._do_dump_hierarchy(compressed, targetDepth);
    if (!pretty) {
      return raw;
    }
    return raw;
  }

  private async _do_dump_hierarchy(compressed = false, maxDepth: number): Promise<string> {
    let lastErr: string | undefined;
    for (let i = 0; i < 3; i += 1) {
      const content = await this.dumpWindowHierarchy(compressed, maxDepth);
      if (content && !/<hierarchy rotation="0" \/>/.test(content)) {
        return content;
      }
      lastErr = "dump hierarchy empty";
      await this.sleep(1);
    }
    throw new Error(lastErr || "dump hierarchy failed");
  }

  async exists(selectorOrObj: Selector | string): Promise<boolean> {
    return this.call<boolean>("exist", [selectorOrObj]);
  }

  async waitForExists(selectorOrObj: Selector | string, timeoutMs = 8_000): Promise<boolean> {
    return this.call<boolean>("waitForExists", [selectorOrObj, timeoutMs]);
  }

  async waitUntilGone(selectorOrObj: Selector | string, timeoutMs = 8_000): Promise<boolean> {
    return this.call<boolean>("waitUntilGone", [selectorOrObj, timeoutMs]);
  }

  async click(xOrSelector: Selector | string | number, yOrCorner?: number | string): Promise<boolean> {
    if (typeof xOrSelector === "number") {
      if (typeof yOrCorner !== "number") {
        throw new Error("click(x, y) requires numeric y");
      }
      const [x, y] = await this._toAbsCoordinates(xOrSelector, yOrCorner);
      return this._operationDelay("click", () => this.call<boolean>("click", [x, y]));
    }

    if (typeof yOrCorner === "string") {
      return this._operationDelay("click", () => this.call<boolean>("click", [xOrSelector, yOrCorner]));
    }
    return this._operationDelay("click", () => this.call<boolean>("click", [xOrSelector]));
  }

  async double_click(x: number, y: number, duration = 0.1): Promise<boolean> {
    const [sx, sy] = await this._toAbsCoordinates(x, y);
    await this._operationDelay("click", () => this.touch.down(sx, sy).sleep(0));
    await this.sleep(duration);
    return this.click(sx, sy);
  }

  async long_click(x: number, y: number, duration = 0.5): Promise<boolean> {
    const [sx, sy] = await this._toAbsCoordinates(x, y);
    return this.call<boolean>("click", [sx, sy, Math.round(duration * 1000)]);
  }

  async longClick(
    target: Selector | string,
    _duration = 0.5
  ): Promise<boolean> {
    return this._operationDelay("click", () => this.call<boolean>("longClick", [target]));
  }

  async swipe(startX: number, startY: number, endX: number, endY: number, duration: number = 0.5, steps?: number): Promise<boolean> {
    if (typeof steps === "undefined" || steps < 1) {
      steps = Math.max(2, Math.floor(duration * 200));
    }
    const [sx, sy] = await this._toAbsCoordinates(startX, startY);
    const [tx, ty] = await this._toAbsCoordinates(endX, endY);
    return this._operationDelay("swipe", () => this.call<boolean>("swipe", [sx, sy, tx, ty, steps]));
  }

  async swipe_points(points: Array<[number, number]>, duration = 0.5): Promise<boolean> {
    const flatten: number[] = [];
    for (const [px, py] of points) {
      const [ax, ay] = await this._toAbsCoordinates(px, py);
      flatten.push(ax, ay);
    }
    const steps = Math.max(1, Math.floor(duration / 0.005));
    return this.call<boolean>("swipePoints", [flatten, steps]);
  }

  async drag(sx: number, sy: number, ex: number, ey: number, duration = 0.5): Promise<boolean> {
    const [startX, startY] = await this._toAbsCoordinates(sx, sy);
    const [endX, endY] = await this._toAbsCoordinates(ex, ey);
    return this._operationDelay("swipe", () => this.call<boolean>("drag", [startX, startY, endX, endY, Math.round(duration * 200)]));
  }

  async press(key: string | number, meta: number | null = null): Promise<boolean | void> {
    return this._operationDelay("press", async () => {
      if (typeof key === "number") {
        return meta ? this.call("pressKeyCode", [key, meta]) : this.call("pressKeyCode", [key]);
      }
      return this.call("pressKey", [key]);
    });
  }

  async long_press(key: string | number): Promise<ShellCommandResult | boolean> {
    if (typeof key === "number") {
      return this.shell(`input keyevent --longpress ${key}`);
    }
    return this.shell(`input keyevent --longpress ${String(key).toUpperCase()}`);
  }

  async pressKey(key: string): Promise<boolean> {
    return this.call<boolean>("pressKey", [key]);
  }

  async press_key(key: string | number, meta = null): Promise<boolean | void> {
    return this.press(key, meta);
  }

  async pressKeyCode(key: string | number, meta?: number): Promise<boolean | void> {
    return this.press(key, meta ?? null);
  }

  async back(times = 1, intervalMs = 300): Promise<void> {
    for (let i = 0; i < times; i += 1) {
      await this.press("back");
      if (i + 1 < times && intervalMs > 0) {
        await this.sleep(intervalMs / 1000);
      }
    }
  }

  async screen_on(): Promise<boolean> {
    return this.call<boolean>("wakeUp", []);
  }

  async screen_off(): Promise<boolean> {
    return this.call<boolean>("sleep", []);
  }

  async orientation(): Promise<string> {
    const info = await this.info();
    const displayRotation = Number(info.displayRotation ?? 0);
    const map: Record<number, string> = { 0: "natural", 1: "left", 2: "upsidedown", 3: "right" };
    return map[displayRotation] ?? "natural";
  }

  async set_orientation(value: string): Promise<boolean> {
    const normalized = Device.ORIENTATION_MAP[value as keyof typeof Device.ORIENTATION_MAP];
    if (!normalized) {
      throw new Error(`invalid orientation: ${value}`);
    }
    return this.call<boolean>("setOrientation", [normalized]);
  }

  async freeze_rotation(freezed = true): Promise<boolean> {
    return this.call<boolean>("freezeRotation", [freezed]);
  }

  async show_touch_trace(pointerLocation = true, showTouches = true): Promise<ShellCommandResult> {
    const out1 = await this.shell(`settings put system pointer_location ${Number(pointerLocation)}`);
    const out2 = await this.shell(`settings put system show_touches ${Number(showTouches)}`);
    return {
      output: `${out1.output}\n${out2.output}`,
      exitCode: out1.exitCode || out2.exitCode,
      returnCode: out1.exitCode || out2.exitCode,
      stdout: `${out1.stdout}\n${out2.stdout}`,
      stderr: `${out1.stderr}\n${out2.stderr}`,
    };
  }

  async window_size(): Promise<[number, number]> {
    if (this._windowSizeCache) {
      return this._windowSizeCache;
    }
    if (this._windowSizePromise) {
      return this._windowSizePromise;
    }

    this._windowSizePromise = (async () => {
      try {
        const size = await this.call<unknown>("windowSize", []);
        const parsed = parseWindowSize(size);
        if (parsed) {
          this._windowSizeCache = parsed;
          return parsed;
        }
      } catch {
        // fallback to adb shell wm size
      }

      const wm = await this.shell("wm size");
      const match = /(\d+)\s*x\s*(\d+)/i.exec(wm.output.replace(/\r/g, ""));
      if (!match) {
        throw new Error("unable to determine window size");
      }
      const parsed: [number, number] = [Number(match[1]), Number(match[2])];
      this._windowSizeCache = parsed;
      return parsed;
    })();

    return this._windowSizePromise.finally(() => {
      this._windowSizePromise = undefined;
    });
  }

  windowSize(): Promise<[number, number]> {
    return this.window_size();
  }

  async implicitly_wait(seconds?: number): Promise<number> {
    if (typeof seconds === "number" && seconds) {
      this.wait_timeout = seconds;
    }
    const timeout = this.wait_timeout;
    return typeof timeout === "number" ? timeout : Device.SETTINGS_DEFAULTS.wait_timeout;
  }

  select(selectorOrObj: Selector | string): DeviceSelectorFacade {
    return new DeviceSelectorFacade(this, selectorOrObj);
  }

  $(selectorOrObj: Selector | string): DeviceSelectorFacade {
    return this.select(selectorOrObj);
  }

  async setText(selectorOrObj: Selector | string, text: string): Promise<boolean> {
    return this.call<boolean>("setText", [selectorOrObj, text]);
  }

  async getText(selectorOrObj: Selector | string): Promise<string> {
    return this.call<string>("getText", [selectorOrObj]);
  }

  async clearTextField(selectorOrObj: Selector | string): Promise<void> {
    await this.call<void>("clearTextField", [selectorOrObj]);
  }

  async clearText(selectorOrObj: Selector | string): Promise<void> {
    return this.clearTextField(selectorOrObj);
  }

  async clear_text(): Promise<void> {
    const imeInstalled = await this.is_input_ime_installed().catch(() => false);
    if (imeInstalled) {
      await this.set_input_ime(true);
      await this._must_broadcast("ADB_KEYBOARD_CLEAR_TEXT");
      return;
    }
    await this.call<void>("clearInputText", []);
  }

  private async _broadcast(action: string, extras: Record<string, string | number> = {}): Promise<{ result: number | null; data: string | null }> {
    const args = ["am", "broadcast", "-a", action];
    for (const [key, value] of Object.entries(extras)) {
      if (typeof value === "number") {
        args.push("--ei", key, String(value));
      } else {
        args.push("--es", key, value);
      }
    }

    const out = await this.shell(args);
    const result = /result=(-?\d+)/.exec(out.output)?.[1];
    const data = /data="([^"]+)"/.exec(out.output)?.[1];
    return {
      result: result ? Number(result) : null,
      data: data ?? null,
    };
  }

  private async _must_broadcast(action: string, extras: Record<string, string | number> = {}): Promise<void> {
    let lastError: Error | null = null;
    for (let i = 0; i < 3; i++) {
      try {
        const payload = await this._broadcast(action, extras);
        if (payload.result === BROADCAST_RESULT_OK) {
          return;
        }
        throw new Error(`broadcast ${action} failed: ${payload.data}`);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (i >= 2) {
          throw lastError;
        }
        await this.sleep(1 + Math.random() * 0.5);
      }
    }
    throw lastError ?? new Error(`broadcast ${action} failed`);
  }

  get clipboard() {
    return {
      get: async () => this.get_clipboard(),
      set: async (text: string) => this.set_clipboard(text),
    };
  }

  async set_clipboard(text: string, label: string | null = null): Promise<boolean> {
    return this.call<boolean>("setClipboard", [label, text]);
  }

  async get_clipboard(): Promise<string | null> {
    return this.call<string | null>("getClipboard", []);
  }

  async clear_text_field(selectorOrObj: Selector | string): Promise<void> {
    return this.clearTextField(selectorOrObj);
  }

  async clear_traversed_text(): Promise<boolean> {
    return this.call<boolean>("clearLastTraversedText", []);
  }

  async last_traversed_text(): Promise<string | null> {
    return this.call<string | null>("getLastTraversedText", []);
  }

  async last_toast(): Promise<string | null> {
    return this.call<string | null>("getLastToast", []);
  }

  async clear_toast(): Promise<boolean> {
    return this.call<boolean>("clearLastToast", []);
  }

  async open_notification(): Promise<boolean> {
    return this.call<boolean>("openNotification", []);
  }

  async open_quick_settings(): Promise<boolean> {
    return this.call<boolean>("openQuickSettings", []);
  }

  async open_url(url: string): Promise<ShellCommandResult> {
    return this.shell(["am", "start", "-a", "android.intent.action.VIEW", "-d", url]);
  }

  async send_keys(text: string, clear = false): Promise<void> {
    if (clear) {
      await this.clear_text();
    }

    const imeInstalled = await this.is_input_ime_installed().catch(() => false);
    if (imeInstalled) {
      await this._send_keys_with_input_ime(text);
      return;
    }

    try {
      await this._send_keys_with_clipboard(text);
      return;
    } catch {
      await this._send_keys_with_input_ime(text);
    }
  }

  private async _send_keys_with_clipboard(text: string): Promise<void> {
    const ok = await this.set_clipboard(text);
    if (!ok) {
      throw new Error("setClipboard failed");
    }
    await this.call("pasteClipboard", []);
  }

  private async _send_keys_with_input_ime(text: string): Promise<void> {
    const encoded = encodeTextToBase64(text);
    await this.set_input_ime();
    try {
      await this._must_broadcast("ADB_KEYBOARD_INPUT_TEXT", { text: encoded });
      await this._must_broadcast("ADB_KEYBOARD_HIDE");
      return;
    } catch {
      await this.setText({ focused: true }, text);
    }
  }

  async input_text(text: string, clear = false): Promise<void> {
    return this.send_keys(text, clear);
  }

  async keyevent(v: string | number): Promise<void> {
    const key = typeof v === "number" ? String(v) : String(v).toUpperCase();
    await this.shell(`input keyevent ${key}`);
  }

  async set_input_ime(enable = true): Promise<boolean> {
    if (!enable) {
      const disable = await this.shell(`ime disable ${quoteShellArg(INPUT_IME_ID)}`);
      return disable.exitCode === 0;
    }

    const installed = await this.is_input_ime_installed();
    if (!installed) {
      return false;
    }

    await this.shell(`ime enable ${quoteShellArg(INPUT_IME_ID)}`);
    await this.shell(`ime set ${quoteShellArg(INPUT_IME_ID)}`);
    await this.shell(`settings put secure default_input_method ${INPUT_IME_ID}`);

    const deadline = Date.now() + 1000;
    while (Date.now() < deadline) {
      const current = await this.current_ime();
      if (current === INPUT_IME_ID) {
        return true;
      }
      await this.sleep(0.1);
    }
    return false;
  }

  async is_input_ime_installed(): Promise<boolean> {
    const out = await this.shell("ime list -s -a");
    const lines = out.output.split(/\r?\n/).map((i) => i.trim()).filter(Boolean);
    return lines.includes(INPUT_IME_ID);
  }

  async current_ime(): Promise<string> {
    const out = await this.shell("settings get secure default_input_method");
    return out.output.trim();
  }

  async hide_keyboard(): Promise<boolean> {
    await this.set_input_ime(true);
    await this._must_broadcast("ADB_KEYBOARD_HIDE");
    return true;
  }

  async set_fastinput_ime(enable = true): Promise<boolean> {
    return this.set_input_ime(enable);
  }

  async wait_fastinput_ime(timeout = 5.0): Promise<boolean> {
    const deadline = Date.now() + Math.max(0, timeout) * 1000;
    while (Date.now() <= deadline) {
      if (await this.is_input_ime_installed()) {
        return true;
      }
      await this.sleep(0.2);
    }
    return false;
  }

  async send_action(code: string | number): Promise<void> {
    await this.set_input_ime(true);
    const map = {
      go: 2,
      search: 3,
      send: 4,
      next: 5,
      done: 6,
      previous: 7,
    } as Record<string, number>;
    if (typeof code === "string" && code in map) {
      await this._must_broadcast("ADB_KEYBOARD_EDITOR_CODE", { code: map[code] });
      return;
    }
    if (typeof code === "number") {
      await this._must_broadcast("ADB_KEYBOARD_EDITOR_CODE", { code });
      return;
    }
    await this._must_broadcast("ADB_KEYBOARD_SMART_ENTER");
  }

  async serial(): Promise<string> {
    const output = await this.shell("getprop ro.serialno");
    return output.output.trim();
  }

  async clickByText(text: string, timeoutMs = 8_000): Promise<boolean> {
    const selector: Selector = { text };
    const ok = await this.waitForExists(selector, timeoutMs);
    if (!ok) {
      return false;
    }
    return this.click(selector);
  }

  async screenshot(format: "base64" | "raw" = "base64", displayId?: number): Promise<string | null> {
    const data = await this.call<string | null>("takeScreenshot", [displayId === undefined ? 1 : displayId, 80]);
    if (data == null) {
      return null;
    }
    if (format === "raw") {
      return data;
    }
    return data;
  }

  path2url(path: string): string {
    const base = this.rpcUrl.replace(/\/jsonrpc\/0$/, "");
    if (path.startsWith("/")) {
      return `${base}${path}`;
    }
    return `${base}/${path}`;
  }

  get touch(): TouchController {
    return {
      down: (x: number, y: number) => {
        const [ax, ay] = this._toAbsCoordinateSync(x, y);
        this.call("injectInputEvent", [0, ax, ay, 0]).catch(() => undefined);
        return this.touch;
      },
      move: (x: number, y: number) => {
        const [ax, ay] = this._toAbsCoordinateSync(x, y);
        this.call("injectInputEvent", [2, ax, ay, 0]).catch(() => undefined);
        return this.touch;
      },
      up: (x: number, y: number) => {
        const [ax, ay] = this._toAbsCoordinateSync(x, y);
        this.call("injectInputEvent", [1, ax, ay, 0]).catch(() => undefined);
        return this.touch;
      },
      sleep: async (seconds: number) => {
        await this.sleep(seconds);
        return this.touch;
      },
    };
  }

  get toast() {
    const get_message = async (
      waitTimeout = 10,
      _cacheTimeout = 10,
      defaultValue: ToastMessage = null
    ): Promise<ToastMessage> => {
      const deadline = Date.now() + waitTimeout * 1000;
      while (Date.now() <= deadline) {
        const message = await this.last_toast();
        if (message) {
          return message;
        }
        await this.sleep(0.5);
      }
      return defaultValue;
    };

    return {
      get_message,
      reset: () => this.clear_toast(),
      show: (text: string, duration = 1.0) => this.call<boolean>("makeToast", [text, duration * 1000]),
    };
  }

  get pos_rel2abs() {
    return (x: number, y: number): [number, number] => {
      return this._toAbsCoordinateSync(x, y);
    };
  }

  async inputTextRobust(
    selectorOrObj: Selector | string,
    text: string,
    opts: InputTextOptions = {}
  ): Promise<boolean> {
    const timeoutMs = opts.timeoutMs ?? this.defaultTimeoutMs;
    try {
      const ok = await this.setText(selectorOrObj, text);
      if (ok) return true;
    } catch {
      // fallback
    }
    try {
      await this.click(selectorOrObj as Selector);
      const ok = await this.setText(selectorOrObj, text);
      if (ok) return true;
    } catch {
      // fallback
    }
    await this.waitForExists(selectorOrObj, timeoutMs);
    return this.setText(selectorOrObj, text);
  }

  async waitForTextContains(text: string, timeoutMs = 8_000, intervalMs = 250): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() <= deadline) {
      const xml = await this.dump_hierarchy(false, false, 30);
      if (xml.includes(text)) {
        return true;
      }
      await this.sleep(intervalMs / 1000);
    }
    return false;
  }

  async waitForText(text: string, timeoutMs = 8_000, intervalMs = 250): Promise<boolean> {
    return this.waitForTextContains(text, timeoutMs, intervalMs);
  }

  async executeShellCommand(command: string, timeoutMs = this.defaultTimeoutMs): Promise<ShellCommandResult> {
    return this.call<ShellCommandResult>("executeShellCommand", [command, timeoutMs]);
  }

  // --- app mixin ---
  protected async _compat_shell_ps(): Promise<string> {
    const first = await this.shell("ps -A");
    const lines = first.output.trim().split(/\r?\n/);
    if (lines.length > 1) {
      return first.output.trim().replace(/\r/g, "\n");
    }
    const fallback = await this.shell("ps");
    return fallback.output.trim().replace(/\r/g, "\n");
  }

  protected async _pidof_app(packageName: string): Promise<number | null> {
    const output = await this._compat_shell_ps();
    for (const line of output.split("\n")) {
      const fields = line.trim().split(/\s+/);
      if (fields.length < 9) {
        continue;
      }
      if (fields[fields.length - 1] === packageName) {
        const pid = Number(fields[1]);
        if (Number.isFinite(pid) && pid > 0) {
          return pid;
        }
      }
    }
    return null;
  }

  async app_current(): Promise<{ package: string; activity: string; pid?: number }> {
    const focusedOutput = await this.shell(["dumpsys", "window", "windows"]);
    const focusedMatch = /mCurrentFocus=Window{.*\s+([^\s]+)\/([^\s]+)\}/.exec(focusedOutput.output);
    if (focusedMatch) {
      return {
        package: focusedMatch[1],
        activity: focusedMatch[2],
      };
    }

    const activitiesOutput = await this.shell(["dumpsys", "activity", "activities"]);
    const resumedMatch = /mResumedActivity: ActivityRecord\{.*?\s+([^\s]+)\/([^\s]+)\s.*?\}/.exec(activitiesOutput.output);
    const expectedPackage = resumedMatch ? resumedMatch[1] : null;

    const topOutput = await this.shell(["dumpsys", "activity", "top"]);
    const activityRE = /ACTIVITY ([^\s]+)\/([^/\s]+) \w+ pid=(\d+)/g;
    let last: { package: string; activity: string; pid: number } | null = null;
    let match: RegExpExecArray | null = null;

    while ((match = activityRE.exec(topOutput.output)) !== null) {
      const current = {
        package: match[1],
        activity: match[2],
        pid: Number(match[3]),
      };
      if (expectedPackage !== null && current.package === expectedPackage) {
        return current;
      }
      last = current;
    }

    if (last) {
      return last;
    }

    throw new Error("Couldn't get focused app");
  }

  async app_install(data: string): Promise<void> {
    await this.shell(`pm install -r ${quoteShellArg(data)}`);
  }

  async wait_activity(activity: string, timeout = 10): Promise<boolean> {
    const deadline = Date.now() + timeout * 1000;
    while (Date.now() <= deadline) {
      const current = await this.app_current();
      if (current.activity === activity) {
        return true;
      }
      await this.sleep(0.5);
    }
    return false;
  }

  async app_start(packageName: string, activity?: string, wait = false, stop = false, useMonkey = false): Promise<void> {
    if (stop) {
      await this.app_stop(packageName);
    }

    if (useMonkey || !activity) {
      await this.shell(["monkey", "-p", packageName, "-c", "android.intent.category.LAUNCHER", "1"]);
      if (wait) {
        await this.app_wait(packageName);
      }
      return;
    }

    await this.shell([
      "am",
      "start",
      "-a",
      "android.intent.action.MAIN",
      "-c",
      "android.intent.category.LAUNCHER",
      "-n",
      `${packageName}/${activity}`,
    ]);
    if (wait) {
      await this.app_wait(packageName);
    }
  }

  async app_wait(packageName: string, timeout = 20.0, front = false): Promise<number> {
    const deadline = Date.now() + timeout * 1000;
    while (Date.now() <= deadline) {
      const pid = await this._pidof_app(packageName);
      if (pid && front) {
        const current = await this.app_current().catch(() => null);
        if (current && current.package === packageName) {
          return pid;
        }
      }
      if (pid && !front) {
        return pid;
      }
      await this.sleep(1);
    }
    return 0;
  }

  async app_list(filter: string | null = null): Promise<string[]> {
    const output = await this.shell(["pm", "list", "packages", ...(filter ? [filter] : [])]);
    const packages = /package:([^\s]+)/g;
    const result: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = packages.exec(output.output)) !== null) {
      result.push(m[1]);
    }
    return result;
  }

  async app_list_running(): Promise<string[]> {
    const [packages, psOutput] = await Promise.all([
      this.app_list(),
      this._compat_shell_ps(),
    ]);
    const packageSet = new Set(packages);
    const running = new Set<string>();
    for (const line of psOutput.split("\n")) {
      const fields = line.trim().split(/\s+/);
      const last = fields[fields.length - 1];
      if (packageSet.has(last)) {
        running.add(last);
      }
    }
    return Array.from(running);
  }

  async app_stop(packageName: string): Promise<void> {
    await this.shell(`am force-stop ${quoteShellArg(packageName)}`);
  }

  async app_stop_all(excludes: string[] = []): Promise<string[]> {
    const ours = ["com.github.uiautomator", "com.github.uiautomator.test"];
    const running = await this.app_list_running();
    const excluded = new Set(excludes.concat(ours));
    const toKill = running.filter((pkg) => !excluded.has(pkg));
    for (const pkg of toKill) {
      await this.app_stop(pkg);
    }
    return toKill;
  }

  async app_clear(packageName: string): Promise<void> {
    await this.shell(`pm clear ${quoteShellArg(packageName)}`);
  }

  async app_uninstall(packageName: string): Promise<boolean> {
    const ret = await this.shell(`pm uninstall ${quoteShellArg(packageName)}`);
    return ret.exitCode === 0;
  }

  async app_uninstall_all(excludes: string[] = [], verbose = false): Promise<string[]> {
    const out = await this.shell("pm list packages -3");
    const pkgs: string[] = [];
    const pkgPattern = /package:([^\s]+)/g;
    let pkgMatch: RegExpExecArray | null;
    while ((pkgMatch = pkgPattern.exec(out.output)) !== null) {
      pkgs.push(pkgMatch[1]);
    }
    const ours = new Set(["com.github.uiautomator", "com.github.uiautomator.test", ...excludes]);
    const targets = pkgs.filter((pkg) => !ours.has(pkg));
    for (const pkg of targets) {
      if (verbose) {
        // eslint-disable-next-line no-console
        console.log("uninstalling", pkg, " ");
      }
      const ok = await this.app_uninstall(pkg);
      if (verbose) {
        // eslint-disable-next-line no-console
        console.log(ok ? "OK" : "FAIL");
      }
    }
    return targets;
  }

  async app_info(packageName: string): Promise<AppInfo> {
    const output = await this.shell(`dumpsys package ${quoteShellArg(packageName)}`);
    const versionNameMatch = /versionName=([^\s]+)/.exec(output.output);
    const versionCodeMatch = /versionCode=([0-9]+)/.exec(output.output);
    if (!versionNameMatch || !versionCodeMatch) {
      throw new Error(`app info not found: ${packageName}`);
    }
    return {
      versionName: versionNameMatch[1],
      versionCode: Number(versionCodeMatch[1]),
    };
  }

  async app_auto_grant_permissions(packageName: string): Promise<void> {
    const out = await this.shell("getprop ro.build.version.sdk");
    const sdk = Number(out.output.trim());
    if (!Number.isFinite(sdk) || sdk < 23) {
      return;
    }
    const dumpsysPackage = await this.shell(["dumpsys", "package", packageName]);
    const target = /targetSdk=(\d+)/.exec(dumpsysPackage.output);
    if (!target) {
      return;
    }
    const targetSdk = Number(target[1]);
    if (!Number.isFinite(targetSdk) || targetSdk < 22) {
      return;
    }
    const permissionPattern = /(android\.\w*\.?permission\.\w+): granted=false/g;
    let m: RegExpExecArray | null;
    while ((m = permissionPattern.exec(dumpsysPackage.output)) !== null) {
      await this.shell(["pm", "grant", packageName, m[1]]);
    }
  }

  // --- compatibility with deprecated hooks ---
  get wait_timeout(): unknown {
    return this._getSetting("wait_timeout");
  }

  set wait_timeout(v: number) {
    this._setSetting("wait_timeout", v);
  }

  get click_post_delay(): unknown {
    return this._getSetting("post_delay");
  }

  set click_post_delay(v: number) {
    this._setSetting("post_delay", v);
  }

  private _maxDepth(): number {
    const maxDepth = this._getSetting("max_depth");
    return typeof maxDepth === "number" ? maxDepth : Device.SETTINGS_DEFAULTS.max_depth;
  }

  async unlock(): Promise<void> {
    const info = await this.info();
    if (info.screenOn) {
      return;
    }
    await this.shell("input keyevent POWER");
    await this.swipe(0.1, 0.9, 0.9, 0.1, 1.0);
  }

  show_float_window(_show = true): void {
    // eslint-disable-next-line no-console
    console.warn("show_float_window is deprecated");
  }

  async make_toast(text: string, duration = 1.0): Promise<boolean> {
    return this.call<boolean>("makeToast", [text, duration * 1000]);
  }

  async setOrientation(value: string): Promise<boolean> {
    return this.set_orientation(value);
  }

  jsonrpc_call<T>(method: string, params: RpcParams = [], timeoutMs = 10): Promise<T> {
    const safeTimeout = normalizeTimeout(timeoutMs, this.defaultTimeoutMs);
    return this.call<T>(method, params, safeTimeout);
  }

  // --- plugin-like entry ---
  watch_context(autostart = true, builtin = false): WatchContext {
    if (!this._watchContext) {
      this._watchContext = new DeviceWatchContext(this, builtin);
    }
    if (autostart) {
      this._watchContext.start().catch(() => undefined);
    }
    return this._watchContext;
  }

  get watcher(): Watcher {
    if (!this._watcher) {
      this._watcher = new DeviceWatcher(this);
    }
    return this._watcher;
  }

  get xpath(): XPathEntry {
    if (!this._xpath) {
      const entry = new DeviceXPathEntry(this);
      const facade = ((query: string, source?: string) => entry.call(query, source)) as XPathEntry;
      facade.global_set = entry.global_set.bind(entry);
      facade.implicitly_wait = entry.implicitly_wait.bind(entry);
      Object.defineProperty(facade, "wait_timeout", {
        get: () => entry.wait_timeout,
      });
      facade._watcher = entry._watcher;
      facade.get_page_source = entry.get_page_source.bind(entry);
      facade.match = entry.match.bind(entry);
      facade.when = entry.when.bind(entry);
      facade.run_watchers = entry.run_watchers.bind(entry);
      facade.watch_background = entry.watch_background.bind(entry);
      facade.watch_stop = entry.watch_stop.bind(entry);
      facade.watch_clear = entry.watch_clear.bind(entry);
      facade.sleep_watch = entry.sleep_watch.bind(entry);
      facade.click = entry.click.bind(entry);
      facade.scroll_to = entry.scroll_to.bind(entry);
      this._xpath = facade;
    }
    return this._xpath;
  }

  get image(): ImagePlugin {
    if (!this._image) {
      this._image = new DeviceImagePlugin(this);
    }
    return this._image;
  }

  get screenrecord(): ScreenrecordController {
    if (!this._screenrecord) {
      const impl = new DeviceScreenrecordPlugin(this);
      const fn: ScreenrecordController = {
        start: impl.start.bind(impl),
        stop: impl.stop.bind(impl),
        get running() {
          return impl.running;
        },
        call: impl.call.bind(impl),
      };
      this._screenrecord = fn;
    }
    return this._screenrecord;
  }

  async swipe_ext(direction: SwipeDirection, scale = 0.5, duration = 0.5): Promise<boolean> {
    const [w, h] = await this.window_size();
    switch (direction) {
      case "left":
        return this.swipe(w * (0.8 * scale), h / 2, w * (0.2 * scale), h / 2, duration);
      case "right":
        return this.swipe(w * (0.2 * scale), h / 2, w * (0.8 * scale), h / 2, duration);
      case "up":
        return this.swipe(w / 2, h * (0.8 * scale), w / 2, h * (0.2 * scale), duration);
      case "down":
        return this.swipe(w / 2, h * (0.2 * scale), w / 2, h * (0.8 * scale), duration);
      default:
        throw new Error(`unsupported direction: ${direction}`);
    }
  }

  protected async call<T>(
    method: string,
    params: RpcParams = [],
    timeoutMs: number = this.defaultTimeoutMs,
    id?: JsonRpcId
  ): Promise<T> {
    const requestId: JsonRpcId = id ?? this.nextId++;
    const payload = {
      jsonrpc: "2.0",
      id: requestId,
      method,
      params,
    };

    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), timeoutMs);
    try {
      const resp = await this.fetchImpl(this.rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: timeoutController.signal,
      });

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} calling ${method}`);
      }

      const data = (await resp.json()) as {
        result?: T;
        error?: JsonRpcError;
      };
      if (data.error) {
        throw new RpcError(method, data.error);
      }
      return data.result as T;
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        throw new RpcTimeoutError(method, timeoutMs);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  protected _operationDelay<T>(method: string, action: () => Promise<T>): Promise<T> {
    const delay = this._getOperationDelay(method);
    const msDelay = delay.map((x) => Math.max(0, Math.round(x * 1000)));
    return (async () => {
      if (msDelay[0] > 0) {
        await this.sleep(msDelay[0] / 1000);
      }
      const value = await action();
      if (msDelay[1] > 0) {
        await this.sleep(msDelay[1] / 1000);
      }
      return value;
    })();
  }

  private async _toAbsCoordinates(x: number, y: number): Promise<[number, number]> {
    if (x >= 1 && y >= 1) {
      return [Math.round(x), Math.round(y)];
    }
    const [w, h] = await this.window_size();
    return [
      x < 1 ? Math.round(w * x) : Math.round(x),
      y < 1 ? Math.round(h * y) : Math.round(y),
    ];
  }

  private _toAbsCoordinateSync(x: number, y: number): [number, number] {
    const size = this._windowSizeCache;
    if (size) {
      const [w, h] = size;
      return [
        x < 1 ? Math.round(w * x) : Math.round(x),
        y < 1 ? Math.round(h * y) : Math.round(y),
      ];
    }
    if (x < 1 || y < 1) {
      throw new Error("window_size is not cached, pass absolute coordinates or call window_size() first");
    }
    return [Math.round(x), Math.round(y)];
  }

  private _getSetting(key: string): unknown {
    return this._settingsData[key];
  }

  private _setSetting(key: string, value: unknown): void {
    if (key in DEPRECATED_SETTINGS) {
      // eslint-disable-next-line no-console
      console.warn(`d.settings["${key}"] is deprecated: ${DEPRECATED_SETTINGS[key]}`);
      return;
    }

    if (key === "operation_delay") {
      if (typeof value === "number") {
        this._settingsData.operation_delay = [value, value];
        return;
      }
      if (Array.isArray(value) && value.length === 2 && typeof value[0] === "number" && typeof value[1] === "number") {
        this._settingsData.operation_delay = [value[0], value[1]];
        return;
      }
      throw new TypeError("operation_delay only accept number or tuple(number, number)");
    }

    if (!(key in this._settingsData)) {
      throw new Error(`invalid settings key: ${key}`);
    }

    const current = this._settingsData[key];
    if (current !== undefined && current !== null && typeof current !== typeof value) {
      throw new TypeError(`invalid type for settings[${key}], expected ${typeof current}`);
    }
    this._settingsData[key] = value;
  }

  private _getOperationDelay(methodName: string): [number, number] {
    const opDelay = this._settingsData.operation_delay;
    const methods = this._settingsData.operation_delay_methods;
    const defaultDelay: [number, number] = [0, 0];
    if (!Array.isArray(opDelay) || !Array.isArray(methods) || methods.indexOf(methodName) < 0) {
      return defaultDelay;
    }
    const before = Number(opDelay[0]) || 0;
    const after = Number(opDelay[1]) || 0;
    return [before, after];
  }

  private shellCommandString(cmd: string | string[]): string {
    return Array.isArray(cmd) ? cmd.map(quoteShellArg).join(" ") : cmd;
  }

  private async _readLocalFileAsBase64(filePath: string): Promise<string | null> {
    try {
      const g: { process?: { versions?: { node?: string } } } = globalThis as unknown as {
        process?: { versions?: { node?: string } };
      };
      if (typeof g.process === "undefined" || !g.process.versions?.node) {
        return null;
      }

      const fs = (globalThis as {
        require?: (mod: string) => { readFile: (path: string) => Promise<unknown> };
      }).require;
      if (!fs) {
        return null;
      }
      const data = await fs("node:fs/promises").readFile(filePath) as { toString: (encoding: string) => string };
      return data.toString("base64");
    } catch {
      return null;
    }
  }

}
