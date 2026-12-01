# DroidArmor

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](https://nodejs.org/)
[![CI](https://github.com/1nsharma-labs/droidarmor/actions/workflows/ci.yml/badge.svg)](https://github.com/1nsharma-labs/droidarmor/actions/workflows/ci.yml)
[![Fund](https://img.shields.io/badge/Sponsor-Polar.sh-7C3AED.svg)](https://polar.sh/1nsharma-labs)

> Zero-dependency Autonomous Android Mobile Agent, Self-Healing UI Test Runner, and Native MCP Server powered by safe ADB automation.

## Architecture

```mermaid
flowchart LR
    M["MCP Client / CLI"] --> C["DroidMcpServer & CLI"]
    C --> P["MobileAgent Planner"]
    P --> U["UiParser (XML Hierarchy & Bounds)"]
    P --> R["Self-Healing MobileTestRunner"]
    U --> A["AdbDriver (execFileSync adb)"]
    R --> A
    A --> D["Android Phone / Emulator"]
```

## Key Features

- **Real ADB Driver:** Safe `execFileSync` bindings for `devices`, `uiautomator dump`, `tap`, `type`, `swipe`, and `keyevent` (fail-closed when no device is connected).
- **Dynamic-First, Coordinate-Fallback:** `MobileTestRunner` resolves text/resource-id locators first and falls back cleanly to verified coordinates.
- **Native MCP Server:** Run `droidarmor mcp` to expose 6 Android automation tools over JSON-RPC `stdio` to Claude Desktop or Cursor.
- **Zero Dependencies:** Pure Node.js ESM (`>=20`).

## 30-Second Quickstart

```bash
git clone https://github.com/1nsharma-labs/droidarmor.git
cd droidarmor

# List connected Android devices / emulators
node core/src/cli/index.js devices

# Inspect live UI elements with exact center coordinates
node core/src/cli/index.js inspect

# Launch MCP stdio server
npm run mcp
```

## Development

```bash
npm run build
npm run lint
npm test
```

## License

[MIT](./LICENSE) © 2026 [1nsharma-labs](https://github.com/1nsharma-labs)
