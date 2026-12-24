# StartupGen AI UI Builder — Figma Plugin

Local Figma plugin files blending your three reference images (**Payline** lime hero / pill navbar / floating cards / CTA footer + **Eduplex** dark sidebar / lime active pill / clean analytics workspace) and mapped to the **StartupGen AI** backend schemas (`backend/app/schemas/*`).

## Files

- [`manifest.json`](./manifest.json) — Figma Plugin API manifest (`editorType: ["figma"]`, `documentAccess: "dynamic-page"`, zero external domains).
- [`code.ts`](./code.ts) — Strictly typed, dynamic-page-compatible Plugin API generator with zero runtime imports.
- [`ui.html`](./ui.html) — PropsKit (`fig-*`) UI for the Figma generative plugin runtime, with an automatic native HTML fallback when loaded via local manifest in Figma Desktop.
- [`tsconfig.json`](./tsconfig.json) & [`package.json`](./package.json) — TypeScript build config to compile `code.ts` → `code.js`.

## Generated responsive frames

| Preset | Output |
| --- | --- |
| **Full responsive suite** | All 4 labeled frames side by side (`01`–`04`) |
| **Desktop landing (1440px)** | Black pill navbar, bold hero headline, nested mini-dashboard preview, floating Payline cards, electric-lime CTA banner, contact/links footer with companion phone card |
| **Desktop dashboard (1440px)** | Deep charcoal sidebar with lime active pill, greeting + search header, 3-up module cards, slim scenario bar chart with lime highlight & dark tooltip, workflow timeline, milestone calendar, report pipeline status pills, circular project progress rings |
| **Tablet workspace (834px)** | Collapsed dark icon rail, lime + dark KPI hero cards, full-width scenario bar chart, 2-column project/pipeline lists, dark export CTA bar |
| **Mobile companion (390px)** | Compact header, lime feasibility hero card, KPI pair, mini revenue scenarios chart, pipeline checklist, floating dark bottom pill navigation |

Customizable controls: **Brand name**, **Greeting name**, **Contact email**, **Currency (`INR` / `USD` / `EUR`)**, **Lime accent**, **Dark surface**, **Chart purple**, floating cards toggle, CTA banner/footer toggle, and optional **Create color variables** (`StartupGen AI Tokens` collection).

## Option A — Import into Figma Desktop (local plugin)

1. Build `code.js`:
   ```powershell
   cd D:\Projects2\GenAI\StartUp-GENAI\figma-plugin
   npm install
   npm run build
   ```
2. Open **Figma Desktop** → **Plugins → Development → Import plugin from manifest…**
3. Select `D:\Projects2\GenAI\StartUp-GENAI\figma-plugin\manifest.json`.
4. Run **StartupGen AI UI Builder** on any Figma Design file.

## Option B — Publish via Figma MCP generative plugins later

Once your Figma account has a **Full** (edit) seat / plugin-creation permission on an eligible plan, ask your assistant to create the plugin and push [`code.ts`](./code.ts) and [`ui.html`](./ui.html) directly via `create_generative_plugin` → `get_generative_plugin` → `update_generative_plugin`. Both files are already authored to match the generative plugin deployment contract (no extra source imports, `figma.showUI(__html__, ...)`, dynamic-page APIs, PropsKit `fig-*` controls, and `localStorage` shim).
