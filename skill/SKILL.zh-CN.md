# TypeScript 手机自动化 Skill（uiautomator2 JSON-RPC）

## 目标

用当前项目的 TypeScript `Device` 客户端稳定执行“单步观察 -> 单步动作 -> 再观察”的手机自动化。

## 适用场景

- 真实设备 UI 自动化（不使用 Python 流程脚本）
- 每次只执行一个动作，由 LLM 根据返回结果决定下一步
- 适合动态 UI 场景（如社交 App）

## 基础约定

- RPC 地址：`http://<device-ip>:9008/jsonrpc/0`
- 每步记录：
  - `app_current()`
  - 关键元素 `exists()/count()/center()`
  - 动作返回值（`click` / `set_text`）
- 优先单步脚本，不写超长一次性流程

## npm 包调用

CommonJS:

```js
const { Device } = require('@uiautomator2/typescript-device');
```

ESM:

```js
import { Device } from '@uiautomator2/typescript-device';
```

## 初始化 Device

```js
const d = new Device({
  rpcUrl: 'http://192.168.50.27:9008/jsonrpc/0',
  defaultTimeoutMs: 30000,
});

await d.ping();
console.log(await d.app_current());
```

## 推荐 API 顺序

1. `d.xpath(...)`（优先）
- 动态页面、中文文本、复杂结构更稳定

2. `d.$({...})`（Python 风格）
- `exists/wait/wait_gone`
- `click/click_exists`
- `set_text/get_text/clear_text`
- `count/instance/at`
- `right/left/up/down`
- `center/screenshot`

## 通用交互模式

### 二段点击入口（菜单展开型）

- 第一次点击：仅展开菜单，`activity` 可能不变
- 第二次点击：进入目标页面

规则：
1. 点击后先看 `app_current()`
2. `activity` 不变则抓 XML，找新浮层
3. 只点击 `@clickable="true"` 节点
4. 不点击同名但 `clickable=false` 的标签

### 二段退出（导航返回 + 确认弹窗）

规则：
1. 先点导航返回（如 `Navigate up`）
2. 处理确认弹窗，优先“不保留内容”（如 `删除/放弃/Discard`）
3. 无弹窗再 `press('back')`
4. 每步后检查 `app_current()` 直到回到目标首页

## 输入策略（中文）

1. 确认输入框存在并聚焦
2. 调用 `set_text`
3. 检查发送/发布按钮是否出现

## 调试清单（点了没反应）

1. 检查 `app_current()` 是否变化
2. 检查节点 `@clickable`
3. 打印节点 `raw`（`content-desc/text/bounds`）
4. 验证是否属于二段点击入口
5. 退出失败时先抓弹窗按钮真实文案
