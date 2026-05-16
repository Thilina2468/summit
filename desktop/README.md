# summit-desktop

Tauri 2 shell that wraps the `web/` frontend as a native desktop app.

## Prerequisites

- **Rust** (`rustup`) — https://rustup.rs
- **Platform deps**:
  - **Windows:** Microsoft Visual Studio C++ Build Tools + WebView2 (ships with Windows 11)
  - **macOS:** Xcode CLT (`xcode-select --install`)
  - **Linux:** `webkit2gtk`, `libssl-dev`, `libgtk-3-dev` (see Tauri docs)

## Dev

From repo root:

```bash
make dev-desktop
```

This runs `bun --cwd ../web run dev` (started by Tauri's `beforeDevCommand`) and opens a native window pointed at `http://localhost:5173`.

## Build

```bash
make build-desktop
```

Outputs to `src-tauri/target/release/bundle/`.

## Adding native commands

Add a `#[tauri::command]` in `src-tauri/src/lib.rs`, register it in `invoke_handler`, then call from React:

```ts
import { invoke } from "@tauri-apps/api/core";
const msg = await invoke<string>("greet", { name: "world" });
```

## Icons

Generate placeholder icons with `bun tauri icon path/to/source.png`. The `icons/` directory is referenced in `tauri.conf.json` but not yet populated — first build will fail until you generate them.
