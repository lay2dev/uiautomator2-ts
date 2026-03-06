# TypeScript Mobile Automation Skill (uiautomator2 JSON-RPC)

## Goal

Use this project's TypeScript `Device` client to run reliable step-by-step mobile automation: observe -> act -> observe.

## When to Use

- Real-device UI automation (without Python flow scripts)
- One action per step, with LLM deciding the next step from fresh output
- Dynamic app UI flows (especially social apps)

## Baseline Rules

- RPC endpoint: `http://<device-ip>:9008/jsonrpc/0`
- Log after every step:
  - `app_current()`
  - key element states `exists()/count()/center()`
  - action return values (`click` / `set_text`)
- Prefer short single-step scripts over long one-shot flows

## Import as npm Package

CommonJS:

```js
const { Device } = require('@uiautomator2/typescript-device');
```

ESM:

```js
import { Device } from '@uiautomator2/typescript-device';
```

## Initialize Device

```js
const d = new Device({
  rpcUrl: 'http://192.168.50.27:9008/jsonrpc/0',
  defaultTimeoutMs: 30000,
});

await d.ping();
console.log(await d.app_current());
```

## Recommended API Priority

1. `d.xpath(...)` (preferred)
- Best for dynamic pages, multilingual text, and complex structures

2. `d.$({...})` (Python-style facade)
- `exists/wait/wait_gone`
- `click/click_exists`
- `set_text/get_text/clear_text`
- `count/instance/at`
- `right/left/up/down`
- `center/screenshot`

## Generic Interaction Patterns

### Two-step entry (menu-expand pattern)

- First tap often expands a menu while `activity` stays unchanged
- Second tap enters the target page

Rules:
1. Check `app_current()` after each tap
2. If `activity` is unchanged, inspect XML for new overlay/menu nodes
3. Click only nodes with `@clickable="true"`
4. Avoid same-label nodes that are `clickable=false`

### Two-step exit (navigate-up + confirm dialog)

Rules:
1. Tap navigate-up first (for example `Navigate up`)
2. Handle confirm dialog, prefer non-keep action (`Delete/Discard`)
3. Use `press('back')` only as fallback
4. Re-check `app_current()` after each step until back at home page

## Chinese Input Strategy

1. Ensure target input exists and is focused
2. Call `set_text`
3. Verify send/post button visibility

## Debug Checklist (tap has no effect)

1. Verify `app_current()` change
2. Verify node `@clickable`
3. Inspect node `raw` (`content-desc/text/bounds`)
4. Confirm whether this is a two-step entry pattern
5. On exit failures, capture actual dialog button texts first
