import type { Device } from "./device";
import type {
  DeviceXPathMatch,
  SwipeDirection,
  WatchContext,
  Watcher,
  WatcherCallback,
  XPathEntry,
  XPathSelector,
  XPathWatcher,
} from "./device";
import * as xpath from "xpath";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";

const XPATH_DEFAULT_WAIT_TIMEOUT = 20;

export class DeviceWatchContext implements WatchContext {
  public started = false;
  private readonly _device: Device;
  private readonly _callbacks: Array<{
    xpaths: string[];
    callback: WatcherCallback;
  }> = [];
  private _pendingXpaths: string[] = [];
  private _runningTimer: ReturnType<typeof setInterval> | null = null;
  private _lastTriggerTime = 0;
  private _builtin: boolean;

  constructor(device: Device, builtin: boolean) {
    this._device = device;
    this._builtin = builtin;
  }

  async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;
    this._lastTriggerTime = Date.now();
    if (this._builtin) {
      this.when("继续使用").call(async ({ selector }) => {
        if (selector) {
          await selector.click();
        }
      });
    }
    this._runningTimer = setInterval(() => {
      void this._run().catch(() => undefined);
    }, 2000);
  }

  async stop(): Promise<void> {
    if (!this.started) {
      return;
    }
    this.started = false;
    if (this._runningTimer !== null) {
      clearInterval(this._runningTimer);
      this._runningTimer = null;
    }
  }

  async close(): Promise<void> {
    await this.stop();
  }

  when(xpath: string): WatchContext {
    this._pendingXpaths.push(xpath);
    return this;
  }

  call(fn: WatcherCallback): void {
    const xpaths = this._pendingXpaths.slice(0);
    if (xpaths.length === 0) {
      throw new Error("when should be called before");
    }
    this._pendingXpaths = [];
    this._callbacks.push({ xpaths, callback: fn });
  }

  click(): void {
    this.call(async ({ selector }) => {
      if (selector) {
        await selector.click();
      }
    });
  }

  async wait_stable(seconds = 5, timeout = 60): Promise<boolean> {
    if (!this.started) {
      await this.start();
    }
    const stableForMs = Math.max(0.1, seconds) * 1000;
    const endAt = Date.now() + timeout * 1000;
    while (Date.now() < endAt) {
      if (Date.now() - this._lastTriggerTime >= stableForMs) {
        return true;
      }
      await this._device.sleep(0.2);
    }
    return false;
  }

  private async _run(): Promise<boolean> {
    if (!this.started) {
      return false;
    }
    const source = await this._device.dump_hierarchy().catch(() => "");
    for (const item of this._callbacks) {
      let last: DeviceXPathMatch | null = null;
      for (const xpath of item.xpaths) {
        const selector = this._device.xpath(xpath, source);
        const ok = await selector.exists();
        if (!ok) {
          last = null;
          break;
        }
        last = selector.get_last_match();
      }
      if (last !== null) {
        this._lastTriggerTime = Date.now();
        await item.callback({
          d: this._device,
          selector: last,
          source,
        });
        return true;
      }
    }
    return false;
  }
}

export class DeviceWatcher implements Watcher {
  public running = false;
  public triggering = false;
  private readonly _device: Device;
  private _watcherTimer: ReturnType<typeof setInterval> | null = null;
  private readonly _watchers: {
    name: string;
    xpaths: string[];
    callback: WatcherCallback;
  }[] = [];

  constructor(device: Device) {
    this._device = device;
  }

  async start(): Promise<void> {
    await this.startWithInterval(2);
  }

  async startWithInterval(interval: number): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    const safeInterval = Math.max(0.2, interval) * 1000;
    this._watcherTimer = setInterval(() => {
      void this.run().catch(() => undefined);
    }, safeInterval);
  }

  async stop(): Promise<void> {
    if (!this.running) {
      return;
    }
    this.running = false;
    if (this._watcherTimer) {
      clearInterval(this._watcherTimer);
      this._watcherTimer = null;
    }
  }

  async reset(): Promise<void> {
    await this.stop();
    this.remove();
  }

  when(xpath?: string): XPathWatcher {
    return new DeviceXPathWatcher(this, xpath, "");
  }

  call(name: string): XPathWatcher {
    return new DeviceXPathWatcher(this, undefined, name);
  }

  async run(source?: string): Promise<boolean> {
    if (!this.running || this.triggering) {
      return false;
    }
    const xml = source ?? (await this._device.dump_hierarchy().catch(() => ""));
    return this._runWatchers(xml);
  }

  remove(name?: string): void {
    if (!name) {
      this._watchers.length = 0;
      return;
    }
    for (let i = this._watchers.length - 1; i >= 0; i -= 1) {
      if (this._watchers[i].name === name) {
        this._watchers.splice(i, 1);
      }
    }
  }

  private async _runWatchers(source: string): Promise<boolean> {
    for (const h of this._watchers) {
      let last: DeviceXPathMatch | null = null;
      for (const xpath of h.xpaths) {
        const selector = this._device.xpath(xpath, source);
        const ok = await selector.exists();
        if (!ok) {
          last = null;
          break;
        }
        last = selector.get_last_match();
      }
      if (!last) {
        continue;
      }
      this.triggering = true;
      try {
        await h.callback({
          d: this._device,
          selector: last,
          source,
        });
      } finally {
        this.triggering = false;
      }
      return true;
    }
    return false;
  }

  _addWatcher(watcher: { name: string; xpaths: string[]; callback: WatcherCallback }) {
    this._watchers.push(watcher);
  }
}

export class DeviceXPathEntry {
  readonly device: Device;

  constructor(device: Device) {
    this.device = device;
  }

  get _watcher(): Watcher {
    return this.device.watcher;
  }

  get wait_timeout(): number {
    const timeout = this.device.wait_timeout;
    return typeof timeout === "number" ? timeout : XPATH_DEFAULT_WAIT_TIMEOUT;
  }

  global_set(key: string, value: unknown): void {
    if (key === "timeout") {
      this.implicitly_wait(Number(value));
      return;
    }
    throw new Error(`invalid xpath key: ${key}`);
  }

  implicitly_wait(timeout: number): void {
    this.device.wait_timeout = timeout;
  }

  call(query: string, source?: string): XPathSelector {
    return new DeviceXPathSelector(query, this, source);
  }

  async get_page_source(): Promise<string> {
    return this.device.dump_hierarchy();
  }

  async match(query: string, source?: string): Promise<boolean> {
    const xml = source ?? await this.get_page_source();
    return xpathMatches(query, xml);
  }

  when(xquery: string): XPathWatcher {
    return this.device.watcher.when(xquery);
  }

  async run_watchers(source?: string): Promise<boolean> {
    return this.device.watcher.run(source);
  }

  async watch_background(interval = 4): Promise<void> {
    await this.device.watcher.startWithInterval(interval);
  }

  async watch_stop(): Promise<void> {
    await this.device.watcher.stop();
  }

  async watch_clear(): Promise<void> {
    await this.device.watcher.reset();
  }

  async sleep_watch(seconds: number): Promise<void> {
    const deadline = Date.now() + seconds * 1000;
    while (Date.now() < deadline) {
      await this.device.watcher.run();
      await this.device.sleep(0.5);
    }
  }

  async click(xpath: string, timeout?: number): Promise<boolean> {
    return this.call(xpath).click(timeout);
  }

  async scroll_to(
    xpath: string,
    _direction: SwipeDirection = "up",
    _maxSwipes = 10
  ): Promise<DeviceXPathMatch | null> {
    const ok = await this.match(xpath);
    if (!ok) {
      return null;
    }
    return this.call(xpath).match().then((m) => m);
  }
}

class DeviceXPathWatcher implements XPathWatcher {
  private readonly _watcher: DeviceWatcher;
  private readonly _name: string;
  private readonly _xpaths: string[];

  constructor(parent: DeviceWatcher, xpath: string | undefined, name = "") {
    this._watcher = parent;
    this._name = name;
    this._xpaths = [];
    if (xpath) {
      this._xpaths.push(xpath);
    }
  }

  when(xpath?: string): XPathWatcher {
    if (typeof xpath === "string") {
      this._xpaths.push(xpath);
    }
    return this;
  }

  call(fn: WatcherCallback): void {
    const callback = fn;
    const xpaths = this._xpaths.slice(0);
    if (xpaths.length === 0) {
      throw new Error("when should be called before");
    }
    this._watcher._addWatcher({
      name: this._name,
      xpaths,
      callback,
    });
  }

  click(): void {
    this.call(async ({ selector }) => {
      if (selector) {
        await selector.click();
      }
    });
  }

  press(key: string): void {
    this.call(async ({ d }) => {
      await d.press(key);
    });
  }
}

class DeviceXPathSelector implements XPathSelector {
  private readonly _query: string;
  private readonly _entry: DeviceXPathEntry;
  private readonly _source?: string;
  private _fallback?: WatcherCallback;

  constructor(query: string, entry: DeviceXPathEntry, source?: string) {
    this._query = query;
    this._entry = entry;
    this._source = source;
  }

  get xpath(): string {
    return this._query;
  }

  async exists(): Promise<boolean> {
    const source = await this._getSource();
    return xpathMatches(this._query, source);
  }

  async get(timeout?: number): Promise<DeviceXPathMatch> {
    const waited = await this.wait(timeout);
    if (!waited) {
      throw new Error(`xpath not found: ${this._query}`);
    }
    const matched = await this.match();
    if (!matched) {
      throw new Error(`xpath not found: ${this._query}`);
    }
    return matched;
  }

  get_last_match(): DeviceXPathMatch | null {
    return this._fallbackMatch;
  }

  async get_text(): Promise<string | null> {
    const last = await this.match();
    if (!last) {
      return null;
    }
    const m = /text="([^"]*)"/.exec(last.raw);
    if (m) {
      return m[1];
    }
    return null;
  }

  async set_text(text: string): Promise<boolean> {
    try {
      const ok = await this._entry.device.jsonrpc_call<boolean>("setText", [this._query, text]);
      if (ok) {
        return true;
      }
    } catch {
      // fallback below
    }
    const matched = await this.match();
    if (!matched) {
      return false;
    }
    const center = getRawBoundsCenter(matched.raw);
    if (!center) {
      return false;
    }
    await this._entry.device.click(center[0], center[1]);
    try {
      await this._entry.device.clear_text();
      await this._entry.device.send_keys(text);
      return true;
    } catch {
      return false;
    }
  }

  async wait(timeout?: number): Promise<boolean> {
    const waitTimeout = typeof timeout === "number" && Number.isFinite(timeout)
      ? timeout * 1000
      : (Number(this._entry.wait_timeout) * 1000) || 20_000;
    const deadline = Date.now() + waitTimeout;
    while (Date.now() <= deadline) {
      const matched = await this.exists();
      if (matched) {
        return true;
      }
      await this._entry.device.sleep(0.25);
    }
    return false;
  }

  async match(): Promise<DeviceXPathMatch | null> {
    const source = await this._getSource();
    const matchedNode = getFirstXPathMatchRaw(this._query, source);
    if (!matchedNode) {
      return null;
    }
    const match = {
      xpath: this._query,
      raw: matchedNode,
      selector: this,
      get_text: async () => {
        const text = /text="([^"]*)"/.exec(matchedNode);
        return text ? text[1] : null;
      },
      click: () => this.click_nowait(),
      long_click: () => this.long_click(),
      screenshot: () => this._entry.device.screenshot("base64"),
    } as DeviceXPathMatch;
    this._fallbackMatch = match;
    return match;
  }

  async wait_gone(timeout?: number): Promise<boolean> {
    const waitTimeout = typeof timeout === "number" && Number.isFinite(timeout)
      ? timeout * 1000
      : (Number(this._entry.wait_timeout) * 1000) || 20_000;
    const deadline = Date.now() + waitTimeout;
    while (Date.now() <= deadline) {
      const exists = await this.exists();
      if (!exists) {
        return true;
      }
      await this._entry.device.sleep(0.25);
    }
    return false;
  }

  async click_nowait(): Promise<boolean> {
    const matched = await this.match();
    if (!matched) {
      return false;
    }
    try {
      const ok = await this._entry.device.jsonrpc_call<boolean>("click", [this._query]);
      if (ok) {
        return true;
      }
    } catch {
      // fallback below
    }
    const center = getRawBoundsCenter(matched.raw);
    if (!center) {
      return false;
    }
    return this._entry.device.click(center[0], center[1]);
  }

  async click(timeout?: number): Promise<boolean> {
    const exists = await this.wait(timeout);
    if (!exists) {
      if (this._fallback && this._fallbackMatch) {
        await this._fallback({
          d: this._entry.device,
          selector: this._fallbackMatch,
        });
      }
      return false;
    }
    return this.click_nowait();
  }

  async click_exists(timeout?: number): Promise<boolean> {
    return this.click(timeout);
  }

  async long_click(): Promise<boolean> {
    try {
      return await this._entry.device.jsonrpc_call<boolean>("longClick", [this._query]);
    } catch {
      return false;
    }
  }

  async screenshot(): Promise<string | null> {
    return this._entry.device.screenshot("base64");
  }

  async all(_source?: string): Promise<DeviceXPathMatch[]> {
    const source = _source ?? await this._getSource();
    const raws = getXPathMatchRaws(this._query, source);
    if (raws.length === 0) {
      return [];
    }
    return raws.map((raw) => ({
      xpath: this._query,
      raw,
      selector: this,
      get_text: async () => {
        const text = /text="([^"]*)"/.exec(raw);
        return text ? text[1] : null;
      },
      click: () => this.click_nowait(),
      long_click: () => this.long_click(),
      screenshot: () => this._entry.device.screenshot("base64"),
    } as DeviceXPathMatch));
  }

  fallback(func?: WatcherCallback, ..._args: unknown[]): XPathSelector {
    this._fallback = func;
    return this;
  }

  private _fallbackMatch: DeviceXPathMatch | null = null;

  private async _getSource(): Promise<string> {
    return this._source ?? this._entry.get_page_source().then((data) => data);
  }
}

function xpathMatches(query: string, xml: string): boolean {
  const normalized = normalizeXPathQuery(query);
  const raw = xml ?? "";
  if (!normalized) {
    return false;
  }
  if (hasXPathMatch(query, raw)) {
    return true;
  }
  if (raw.includes(normalized) || raw.includes(query)) {
    return true;
  }
  return rawHasSimpleAttributeMatch(query, raw);
}

function rawHasSimpleAttributeMatch(query: string, raw: string): boolean {
  const textEq = /@text\s*=\s*["']([^"']+)["']/.exec(query);
  if (textEq && raw.includes(`text="${textEq[1]}"`)) {
    return true;
  }
  const textContains = /contains\(\s*@text\s*,\s*["']([^"']+)["']\s*\)/.exec(query);
  if (textContains && raw.includes(`text="${textContains[1]}"`)) {
    return true;
  }
  const descEq = /@content-desc\s*=\s*["']([^"']+)["']/.exec(query);
  if (descEq && raw.includes(`content-desc="${descEq[1]}"`)) {
    return true;
  }
  const descContains = /contains\(\s*@content-desc\s*,\s*["']([^"']+)["']\s*\)/.exec(query);
  if (descContains && raw.includes(`content-desc="${descContains[1]}"`)) {
    return true;
  }
  return false;
}

function normalizeXPathQuery(query: string): string {
  return query.trim().replace(/["']/g, "");
}

function hasXPathMatch(query: string, xml: string): boolean {
  try {
    const nodes = getXPathMatchNodes(query, xml);
    return nodes.length > 0;
  } catch {
    return false;
  }
}

function getXPathMatchNodes(query: string, xml: string): unknown[] {
  const doc = new DOMParser({
    errorHandler: {
      warning: () => undefined,
      error: () => undefined,
      fatalError: () => undefined,
    },
  }).parseFromString(xml, "text/xml");
  const selected = xpath.select(query, doc);
  if (Array.isArray(selected)) {
    return selected;
  }
  if (selected == null) {
    return [];
  }
  if (typeof selected === "boolean") {
    return selected ? [selected] : [];
  }
  return [selected];
}

function getFirstXPathMatchRaw(query: string, xml: string): string | null {
  const matches = getXPathMatchRaws(query, xml);
  return matches.length > 0 ? matches[0] : null;
}

function getXPathMatchRaws(query: string, xml: string): string[] {
  const serializer = new XMLSerializer();
  const results: string[] = [];
  try {
    for (const node of getXPathMatchNodes(query, xml)) {
      if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
        results.push(String(node));
        continue;
      }
      try {
        const raw = serializer.serializeToString(node as Node);
        if (raw) {
          results.push(raw);
        }
      } catch {
        results.push(String(node));
      }
    }
  } catch {
    return [];
  }
  return results;
}

function getRawBoundsCenter(rawNode: string): [number, number] | null {
  const match = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(rawNode);
  if (!match) {
    return null;
  }
  const left = Number.parseInt(match[1], 10);
  const top = Number.parseInt(match[2], 10);
  const right = Number.parseInt(match[3], 10);
  const bottom = Number.parseInt(match[4], 10);
  return [
    Math.round((left + right) / 2),
    Math.round((top + bottom) / 2),
  ];
}
