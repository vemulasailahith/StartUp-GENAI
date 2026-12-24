// StartupGen AI UI Builder — Figma Plugin (dynamic-page compatible)
// Blends Payline (lime hero, pill navbar, floating KPI cards, CTA footer)
// with Eduplex (deep charcoal sidebar, lime active pill, crisp analytics workspace)
// mapped to the StartupGen AI FastAPI backend schemas.

const PANEL_WIDTH = 300
const PREFS_KEY = 'startupgen_ui_prefs_v1'
const RELAUNCH_DESC = 'Regenerate StartupGen AI responsive UI frames'

type ScreenPreset = 'suite' | 'landing' | 'dashboard' | 'tablet' | 'mobile'
type CurrencyCode = 'INR' | 'USD' | 'EUR'

interface PluginConfig {
  preset: ScreenPreset
  brandName: string
  userName: string
  contactEmail: string
  currency: CurrencyCode
  accentColor: string
  darkColor: string
  chartColor: string
  includeFloatingCards: boolean
  includeFooter: boolean
  createVariables: boolean
}

type UiToSandboxMessage =
  | { type: 'ready' }
  | { type: 'resize'; height: number }
  | { type: 'generate'; config: Partial<PluginConfig> }

interface Palette {
  accent: RGB
  accentSoft: RGB
  accentDark: RGB
  dark: RGB
  darkElevated: RGB
  darkBorder: RGB
  ink: RGB
  inkSecondary: RGB
  inkMuted: RGB
  chart: RGB
  chartSoft: RGB
  bgCanvas: RGB
  white: RGB
  border: RGB
  coralBg: RGB
  coralInk: RGB
  lavenderBg: RGB
  lavenderInk: RGB
  amberBg: RGB
  amberInk: RGB
  mintBg: RGB
  mintInk: RGB
  tealInk: RGB
  pinkInk: RGB
}

interface FontSet {
  regular: FontName
  medium: FontName
  semibold: FontName
  bold: FontName
}

const DEFAULT_CONFIG: PluginConfig = {
  preset: 'suite',
  brandName: 'StartupGen AI',
  userName: 'Taylor',
  contactEmail: 'hello@startupgen.ai',
  currency: 'INR',
  accentColor: '#C8F928',
  darkColor: '#151621',
  chartColor: '#6F2CF4',
  includeFloatingCards: true,
  includeFooter: true,
  createVariables: false,
}

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
}

// ---------------------------------------------------------------------------
// Plugin initialization & message routing
// ---------------------------------------------------------------------------

figma.root.setRelaunchData({ open: RELAUNCH_DESC })
figma.showUI(__html__, { width: PANEL_WIDTH, height: 520, themeColors: true })

figma.ui.onmessage = async (message: UiToSandboxMessage) => {
  if (message.type === 'resize') {
    const nextHeight = Math.max(180, Math.min(900, Math.round(message.height)))
    figma.ui.resize(PANEL_WIDTH, nextHeight)
    return
  }

  if (message.type === 'ready') {
    const saved = await loadPrefs()
    figma.ui.postMessage({ type: 'init', config: saved })
    return
  }

  if (message.type === 'generate') {
    try {
      const config = sanitizeConfig(message.config)
      await savePrefs(config)
      figma.ui.postMessage({ type: 'status', text: 'Loading fonts...', tone: 'neutral' })
      const fonts = await loadFonts()
      const palette = buildPalette(config)

      if (config.createVariables) {
        figma.ui.postMessage({ type: 'status', text: 'Creating color variables...', tone: 'neutral' })
        await upsertColorVariables(config, palette)
      }

      figma.ui.postMessage({ type: 'status', text: 'Building responsive frames...', tone: 'neutral' })
      const created = buildOutput(config, palette, fonts)

      figma.currentPage.selection = [created]
      figma.viewport.scrollAndZoomIntoView([created])
      created.setRelaunchData({ open: RELAUNCH_DESC })

      const countText = config.preset === 'suite' ? '4 responsive frames' : '1 responsive frame'
      figma.ui.postMessage({ type: 'done', text: `Created ${countText}` })
      figma.notify(`StartupGen AI UI Builder created ${countText}.`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected error while generating frames.'
      figma.ui.postMessage({ type: 'error', text: msg.slice(0, 120) })
      figma.notify(`Generation failed: ${msg}`, { error: true })
    }
  }
}

// ---------------------------------------------------------------------------
// Config, preferences & color utilities
// ---------------------------------------------------------------------------

function clampText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, maxLen) : fallback
}

function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const clean = value.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback
  return `#${clean.toUpperCase()}`
}

function sanitizeConfig(input?: Partial<PluginConfig>): PluginConfig {
  const validPresets: ScreenPreset[] = ['suite', 'landing', 'dashboard', 'tablet', 'mobile']
  const validCurrencies: CurrencyCode[] = ['INR', 'USD', 'EUR']
  const preset =
    input?.preset && validPresets.includes(input.preset) ? input.preset : DEFAULT_CONFIG.preset
  const currency =
    input?.currency && validCurrencies.includes(input.currency)
      ? input.currency
      : DEFAULT_CONFIG.currency

  return {
    preset,
    brandName: clampText(input?.brandName, DEFAULT_CONFIG.brandName, 40),
    userName: clampText(input?.userName, DEFAULT_CONFIG.userName, 32),
    contactEmail: clampText(input?.contactEmail, DEFAULT_CONFIG.contactEmail, 64),
    currency,
    accentColor: normalizeHex(input?.accentColor, DEFAULT_CONFIG.accentColor),
    darkColor: normalizeHex(input?.darkColor, DEFAULT_CONFIG.darkColor),
    chartColor: normalizeHex(input?.chartColor, DEFAULT_CONFIG.chartColor),
    includeFloatingCards:
      typeof input?.includeFloatingCards === 'boolean'
        ? input.includeFloatingCards
        : DEFAULT_CONFIG.includeFloatingCards,
    includeFooter:
      typeof input?.includeFooter === 'boolean'
        ? input.includeFooter
        : DEFAULT_CONFIG.includeFooter,
    createVariables:
      typeof input?.createVariables === 'boolean'
        ? input.createVariables
        : DEFAULT_CONFIG.createVariables,
  }
}

async function loadPrefs(): Promise<PluginConfig> {
  try {
    const raw = await figma.clientStorage.getAsync(PREFS_KEY)
    if (raw && typeof raw === 'object') {
      return sanitizeConfig(raw as Partial<PluginConfig>)
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
  return DEFAULT_CONFIG
}

async function savePrefs(config: PluginConfig): Promise<void> {
  try {
    await figma.clientStorage.setAsync(PREFS_KEY, config)
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

function hexToRgb(hex: string): RGB {
  const clean = normalizeHex(hex, '#000000').slice(1)
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255,
  }
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t))
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  }
}

function rgbToHex(c: RGB): string {
  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')
  return `#${toByte(c.r)}${toByte(c.g)}${toByte(c.b)}`.toUpperCase()
}

function buildPalette(config: PluginConfig): Palette {
  const white: RGB = { r: 1, g: 1, b: 1 }
  const black: RGB = { r: 0.055, g: 0.06, b: 0.075 }
  const accent = hexToRgb(config.accentColor)
  const dark = hexToRgb(config.darkColor)
  const chart = hexToRgb(config.chartColor)

  return {
    accent,
    accentSoft: mixRgb(accent, white, 0.78),
    accentDark: mixRgb(accent, black, 0.35),
    dark,
    darkElevated: mixRgb(dark, white, 0.08),
    darkBorder: mixRgb(dark, white, 0.14),
    ink: hexToRgb('#111318'),
    inkSecondary: hexToRgb('#5A6070'),
    inkMuted: hexToRgb('#8A90A2'),
    chart,
    chartSoft: mixRgb(chart, white, 0.84),
    bgCanvas: hexToRgb('#F8F9FB'),
    white,
    border: hexToRgb('#E6E8EE'),
    coralBg: hexToRgb('#FDECE6'),
    coralInk: hexToRgb('#DE6B47'),
    lavenderBg: hexToRgb('#EEEAFD'),
    lavenderInk: hexToRgb('#6E56CF'),
    amberBg: hexToRgb('#FDF3DF'),
    amberInk: hexToRgb('#B97A18'),
    mintBg: mixRgb(accent, white, 0.82),
    mintInk: hexToRgb('#4F7F0F'),
    tealInk: hexToRgb('#17B26A'),
    pinkInk: hexToRgb('#EE46BC'),
  }
}

function money(currency: CurrencyCode, amount: string): string {
  return `${CURRENCY_SYMBOLS[currency]}${amount}`
}

async function loadFonts(): Promise<FontSet> {
  const candidates: FontSet[] = [
    {
      regular: { family: 'Inter', style: 'Regular' },
      medium: { family: 'Inter', style: 'Medium' },
      semibold: { family: 'Inter', style: 'Semi Bold' },
      bold: { family: 'Inter', style: 'Bold' },
    },
    {
      regular: { family: 'Roboto', style: 'Regular' },
      medium: { family: 'Roboto', style: 'Medium' },
      semibold: { family: 'Roboto', style: 'Medium' },
      bold: { family: 'Roboto', style: 'Bold' },
    },
  ]

  for (const set of candidates) {
    try {
      await Promise.all([
        figma.loadFontAsync(set.regular),
        figma.loadFontAsync(set.medium),
        figma.loadFontAsync(set.semibold),
        figma.loadFontAsync(set.bold),
      ])
      return set
    } catch {
      // Try next font family fallback.
    }
  }
  throw new Error('Could not load Inter or Roboto fonts in this Figma environment.')
}

async function upsertColorVariables(config: PluginConfig, p: Palette): Promise<void> {
  try {
    const collections = await figma.variables.getLocalVariableCollectionsAsync()
    let collection = collections.find((c) => c.name === 'StartupGen AI Tokens')
    if (!collection) {
      collection = figma.variables.createVariableCollection('StartupGen AI Tokens')
    }
    const modeId = collection.modes[0].modeId
    const existing = await figma.variables.getLocalVariablesAsync('COLOR')
    const byName = new Map(
      existing.filter((v) => v.variableCollectionId === collection!.id).map((v) => [v.name, v])
    )

    const entries: Array<[string, RGB]> = [
      ['brand/lime-accent', p.accent],
      ['brand/lime-soft', p.accentSoft],
      ['brand/dark-surface', p.dark],
      ['brand/chart-accent', p.chart],
      ['surface/canvas', p.bgCanvas],
      ['surface/card', p.white],
      ['border/subtle', p.border],
      ['text/primary', p.ink],
      ['text/secondary', p.inkSecondary],
      ['text/muted', p.inkMuted],
    ]

    for (const [name, color] of entries) {
      let variable = byName.get(name)
      if (!variable) {
        variable = figma.variables.createVariable(name, collection, 'COLOR')
      }
      variable.setValueForMode(modeId, color)
      variable.description = `StartupGen AI token for ${config.brandName}`
    }
  } catch {
    figma.notify('Skipped creating variables (not supported in current file plan).')
  }
}

// ---------------------------------------------------------------------------
// Primitive helpers (clean immutable paints & shadows)
// ---------------------------------------------------------------------------

function solid(color: RGB, opacity = 1): SolidPaint {
  return { type: 'SOLID', color, opacity }
}

function limeGradient(accent: RGB, white: RGB): GradientPaint {
  const bright = mixRgb(accent, white, 0.24)
  const deep = mixRgb(accent, { r: 0.55, g: 0.85, b: 0.02 }, 0.25)
  return {
    type: 'GRADIENT_LINEAR',
    gradientTransform: [
      [0.85, 0.45, -0.05],
      [-0.45, 0.85, 0.3],
    ],
    gradientStops: [
      { position: 0, color: { r: deep.r, g: deep.g, b: deep.b, a: 1 } },
      { position: 0.52, color: { r: accent.r, g: accent.g, b: accent.b, a: 1 } },
      { position: 1, color: { r: bright.r, g: bright.g, b: bright.b, a: 1 } },
    ],
  }
}

function softGlowGradient(accent: RGB, white: RGB): GradientPaint {
  return {
    type: 'GRADIENT_LINEAR',
    gradientTransform: [
      [0, -1, 1],
      [1, 0, 0],
    ],
    gradientStops: [
      { position: 0, color: { r: accent.r, g: accent.g, b: accent.b, a: 0.42 } },
      { position: 0.65, color: { r: mixRgb(accent, white, 0.55).r, g: mixRgb(accent, white, 0.55).g, b: mixRgb(accent, white, 0.55).b, a: 0.12 } },
      { position: 1, color: { r: white.r, g: white.g, b: white.b, a: 0 } },
    ],
  }
}

function cardShadow(alpha = 0.05, blur = 20, y = 8): DropShadowEffect {
  return {
    type: 'DROP_SHADOW',
    color: { r: 0.07, g: 0.08, b: 0.13, a: alpha },
    offset: { x: 0, y },
    radius: blur,
    spread: 0,
    visible: true,
    blendMode: 'NORMAL',
  }
}

function floatShadow(): DropShadowEffect {
  return {
    type: 'DROP_SHADOW',
    color: { r: 0.06, g: 0.07, b: 0.12, a: 0.1 },
    offset: { x: 0, y: 18 },
    radius: 40,
    spread: -4,
    visible: true,
    blendMode: 'NORMAL',
  }
}

function mkFrame(
  name: string,
  opts: {
    width?: number
    height?: number
    fills?: Paint[]
    radius?: number
    stroke?: RGB
    strokeOpacity?: number
    strokeWeight?: number
    effects?: Effect[]
    layout?: 'HORIZONTAL' | 'VERTICAL' | 'NONE'
    gap?: number
    padX?: number
    padY?: number
    padTop?: number
    padRight?: number
    padBottom?: number
    padLeft?: number
    align?: 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN'
    crossAlign?: 'MIN' | 'CENTER' | 'MAX'
    clip?: boolean
  } = {}
): FrameNode {
  const f = figma.createFrame()
  f.name = name
  f.clipsContent = opts.clip ?? false
  f.fills = opts.fills ?? []
  if (opts.radius !== undefined) f.cornerRadius = opts.radius
  if (opts.stroke) {
    f.strokes = [solid(opts.stroke, opts.strokeOpacity ?? 1)]
    f.strokeWeight = opts.strokeWeight ?? 1
  }
  if (opts.effects) f.effects = opts.effects
  if (opts.width !== undefined && opts.height !== undefined) {
    f.resize(opts.width, opts.height)
  }
  if (opts.layout && opts.layout !== 'NONE') {
    f.layoutMode = opts.layout
    f.itemSpacing = opts.gap ?? 0
    f.paddingTop = opts.padTop ?? opts.padY ?? 0
    f.paddingRight = opts.padRight ?? opts.padX ?? 0
    f.paddingBottom = opts.padBottom ?? opts.padY ?? 0
    f.paddingLeft = opts.padLeft ?? opts.padX ?? 0
    f.primaryAxisAlignItems = opts.align ?? 'MIN'
    f.counterAxisAlignItems = opts.crossAlign ?? 'MIN'
    f.primaryAxisSizingMode = opts.layout === 'VERTICAL' && opts.height !== undefined ? 'FIXED' : 'AUTO'
    f.counterAxisSizingMode = opts.layout === 'VERTICAL' && opts.width !== undefined ? 'FIXED' : 'AUTO'
    if (opts.layout === 'HORIZONTAL') {
      f.primaryAxisSizingMode = opts.width !== undefined ? 'FIXED' : 'AUTO'
      f.counterAxisSizingMode = opts.height !== undefined ? 'FIXED' : 'AUTO'
    }
  }
  return f
}

function mkText(
  content: string,
  size: number,
  font: FontName,
  color: RGB,
  opts: { lineHeight?: number; letterSpacing?: number; align?: 'LEFT' | 'CENTER' | 'RIGHT'; width?: number } = {}
): TextNode {
  const t = figma.createText()
  t.fontName = font
  t.fontSize = size
  t.characters = content
  t.fills = [solid(color)]
  if (opts.lineHeight !== undefined) {
    t.lineHeight = { value: opts.lineHeight, unit: 'PIXELS' }
  }
  if (opts.letterSpacing !== undefined) {
    t.letterSpacing = { value: opts.letterSpacing, unit: 'PERCENT' }
  }
  if (opts.align) t.textAlignHorizontal = opts.align
  if (opts.width !== undefined) {
    t.textAutoResize = 'HEIGHT'
    t.resize(opts.width, t.height)
  }
  return t
}

function svgIcon(svg: string, width: number, name: string, height = width): FrameNode {
  const node = figma.createNodeFromSvg(svg)
  node.name = name
  node.resize(width, height)
  node.fills = []
  return node
}

function brandMarkSvg(strokeHex: string, accentHex: string): string {
  return `<svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="14" cy="14" r="13" fill="${strokeHex}"/>
    <path d="M5 10.5C9 7.5 19 7.5 23 10.5" stroke="${accentHex}" stroke-width="2" stroke-linecap="round"/>
    <path d="M4 14.5C9 11.5 19 11.5 24 14.5" stroke="${accentHex}" stroke-width="2" stroke-linecap="round"/>
    <path d="M6 18.5C10 16 18 16 22 18.5" stroke="${accentHex}" stroke-width="2" stroke-linecap="round"/>
  </svg>`
}

function navIconSvg(kind: string, colorHex: string): string {
  const paths: Record<string, string> = {
    grid: `<rect x="3" y="3" width="7" height="7" rx="1.8" stroke="${colorHex}" stroke-width="1.7"/><rect x="14" y="3" width="7" height="7" rx="1.8" stroke="${colorHex}" stroke-width="1.7"/><rect x="3" y="14" width="7" height="7" rx="1.8" stroke="${colorHex}" stroke-width="1.7"/><rect x="14" y="14" width="7" height="7" rx="1.8" stroke="${colorHex}" stroke-width="1.7"/>`,
    folder: `<path d="M3 7.5C3 6.1 4.1 5 5.5 5H9.2L11 7H18.5C19.9 7 21 8.1 21 9.5V17.5C21 18.9 19.9 20 18.5 20H5.5C4.1 20 3 18.9 3 17.5V7.5Z" stroke="${colorHex}" stroke-width="1.7" stroke-linejoin="round"/>`,
    spark: `<path d="M12 3L14.2 9.2L20.5 11.5L14.2 13.8L12 20L9.8 13.8L3.5 11.5L9.8 9.2L12 3Z" stroke="${colorHex}" stroke-width="1.6" stroke-linejoin="round"/>`,
    shield: `<path d="M12 3L19 6V11.5C19 16 15.8 19.5 12 21C8.2 19.5 5 16 5 11.5V6L12 3Z" stroke="${colorHex}" stroke-width="1.7" stroke-linejoin="round"/>`,
    globe: `<circle cx="12" cy="12" r="8.5" stroke="${colorHex}" stroke-width="1.7"/><path d="M3.5 12H20.5M12 3.5C14.8 6.5 14.8 17.5 12 20.5M12 3.5C9.2 6.5 9.2 17.5 12 20.5" stroke="${colorHex}" stroke-width="1.5"/>`,
    chart: `<path d="M4 19.5H20M7 16V11M12 16V6M17 16V9" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>`,
    doc: `<path d="M6 3.5H14.5L18.5 7.5V20.5H6V3.5Z" stroke="${colorHex}" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.5 12H15M9.5 15.5H13.5" stroke="${colorHex}" stroke-width="1.6" stroke-linecap="round"/>`,
    search: `<circle cx="10.5" cy="10.5" r="6.5" stroke="${colorHex}" stroke-width="1.8"/><path d="M15.5 15.5L20 20" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>`,
    arrowRight: `<path d="M5 12H19M13.5 6.5L19 12L13.5 17.5" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    arrowUpRight: `<path d="M7 17L17 7M9 7H17V15" stroke="${colorHex}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`,
    settings: `<circle cx="12" cy="12" r="3" stroke="${colorHex}" stroke-width="1.7"/><circle cx="12" cy="12" r="8" stroke="${colorHex}" stroke-width="1.5" stroke-dasharray="3 3"/>`,
    check: `<path d="M5 12.5L9.5 17L19 7.5" stroke="${colorHex}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
    plus: `<path d="M12 5V19M5 12H19" stroke="${colorHex}" stroke-width="2.2" stroke-linecap="round"/>`,
    phone: `<rect x="7" y="3" width="10" height="18" rx="2.2" stroke="${colorHex}" stroke-width="1.7"/><circle cx="12" cy="17.5" r="1" fill="${colorHex}"/>`,
    trend: `<path d="M4 16L9.5 10.5L13 14L20 7M15.5 7H20V11.5" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    bell: `<path d="M18 15.5V10.5C18 7.2 15.3 4.5 12 4.5C8.7 4.5 6 7.2 6 10.5V15.5L4 17.5H20L18 15.5Z" stroke="${colorHex}" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 19.5C10.5 20.4 11.2 21 12 21C12.8 21 13.5 20.4 14 19.5" stroke="${colorHex}" stroke-width="1.6" stroke-linecap="round"/>`,
    layers: `<path d="M12 3.5L20.5 8L12 12.5L3.5 8L12 3.5Z" stroke="${colorHex}" stroke-width="1.6" stroke-linejoin="round"/><path d="M3.5 12.5L12 17L20.5 12.5" stroke="${colorHex}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  }
  const body = paths[kind] ?? paths.grid
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
}

function sparklineSvg(points: string, colorHex: string, width = 148, height = 30): string {
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="${points}" stroke="${colorHex}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`
}

function mkPill(
  text: string,
  bg: RGB,
  fg: RGB,
  font: FontName,
  opts: { size?: number; padX?: number; padY?: number; stroke?: RGB } = {}
): FrameNode {
  const pill = mkFrame(`Pill / ${text}`, {
    layout: 'HORIZONTAL',
    align: 'CENTER',
    crossAlign: 'CENTER',
    padX: opts.padX ?? 12,
    padY: opts.padY ?? 6,
    radius: 999,
    fills: [solid(bg)],
    stroke: opts.stroke,
  })
  pill.appendChild(mkText(text, opts.size ?? 11, font, fg))
  return pill
}

function mkRing(ratio: number, color: RGB, track: RGB, size = 34): FrameNode {
  const wrap = mkFrame(`Progress ${Math.round(ratio * 100)}%`, { width: size, height: size })
  const bg = figma.createEllipse()
  bg.resize(size, size)
  bg.fills = [solid(track)]
  bg.arcData = { startingAngle: 0, endingAngle: Math.PI * 2, innerRadius: 0.72 }
  wrap.appendChild(bg)

  const fg = figma.createEllipse()
  fg.resize(size, size)
  fg.fills = [solid(color)]
  fg.arcData = {
    startingAngle: -Math.PI / 2,
    endingAngle: -Math.PI / 2 + Math.PI * 2 * Math.max(0.05, Math.min(1, ratio)),
    innerRadius: 0.72,
  }
  wrap.appendChild(fg)
  return wrap
}

function mkMiniPurpleChart(p: Palette, fonts: FontSet, title: string): FrameNode {
  const card = mkFrame('Floating / Average Projection Chart', {
    width: 212,
    layout: 'VERTICAL',
    gap: 14,
    padX: 16,
    padY: 16,
    radius: 18,
    fills: [solid(p.white)],
    stroke: p.border,
    effects: [floatShadow()],
  })
  card.appendChild(mkText(title, 10, fonts.medium, p.inkSecondary))

  const barRow = mkFrame('Bars', {
    width: 180,
    height: 92,
    layout: 'HORIZONTAL',
    gap: 10,
    align: 'SPACE_BETWEEN',
    crossAlign: 'MAX',
  })
  const data: Array<[string, number, boolean]> = [
    ['Jul', 28, false],
    ['Aug', 62, true],
    ['Sep', 38, false],
    ['Oct', 78, true],
    ['Nov', 50, false],
    ['Dec', 42, false],
  ]
  for (const [label, h, strong] of data) {
    const col = mkFrame(`Col ${label}`, { layout: 'VERTICAL', gap: 6, crossAlign: 'CENTER' })
    const bar = mkFrame(`Bar ${label}`, {
      width: 16,
      height: h,
      radius: 999,
      fills: [solid(strong ? p.chart : mixRgb(p.chart, p.white, 0.35))],
    })
    col.appendChild(bar)
    col.appendChild(mkText(label, 9, fonts.medium, p.inkMuted))
    barRow.appendChild(col)
  }
  card.appendChild(barRow)
  return card
}

// ---------------------------------------------------------------------------
// Top-level orchestrator
// ---------------------------------------------------------------------------

function buildOutput(config: PluginConfig, p: Palette, fonts: FontSet): FrameNode {
  const center = figma.viewport.center

  if (config.preset === 'landing') {
    const f = buildDesktopLanding(config, p, fonts)
    f.x = Math.round(center.x - f.width / 2)
    f.y = Math.round(center.y - f.height / 2)
    figma.currentPage.appendChild(f)
    return f
  }
  if (config.preset === 'dashboard') {
    const f = buildDesktopDashboard(config, p, fonts)
    f.x = Math.round(center.x - f.width / 2)
    f.y = Math.round(center.y - f.height / 2)
    figma.currentPage.appendChild(f)
    return f
  }
  if (config.preset === 'tablet') {
    const f = buildTabletWorkspace(config, p, fonts)
    f.x = Math.round(center.x - f.width / 2)
    f.y = Math.round(center.y - f.height / 2)
    figma.currentPage.appendChild(f)
    return f
  }
  if (config.preset === 'mobile') {
    const f = buildMobileCompanion(config, p, fonts)
    f.x = Math.round(center.x - f.width / 2)
    f.y = Math.round(center.y - f.height / 2)
    figma.currentPage.appendChild(f)
    return f
  }

  // Full responsive suite: labeled horizontal showcase
  const suite = mkFrame(`${config.brandName} — Responsive UI Suite`, {
    layout: 'HORIZONTAL',
    gap: 64,
    padX: 64,
    padY: 64,
    radius: 36,
    fills: [solid(hexToRgb('#E6E7EC'))],
    crossAlign: 'MIN',
  })

  const entries: Array<[string, FrameNode]> = [
    ['01 / Desktop Landing · 1440px (Payline Blend)', buildDesktopLanding(config, p, fonts)],
    ['02 / Desktop Dashboard · 1440px (Eduplex + StartupGen Blend)', buildDesktopDashboard(config, p, fonts)],
    ['03 / Tablet Workspace · 834px', buildTabletWorkspace(config, p, fonts)],
    ['04 / Mobile Companion · 390px', buildMobileCompanion(config, p, fonts)],
  ]

  for (const [label, screen] of entries) {
    const slot = mkFrame(label, { layout: 'VERTICAL', gap: 16 })
    slot.appendChild(mkText(label, 18, fonts.semibold, p.inkSecondary))
    slot.appendChild(screen)
    suite.appendChild(slot)
  }

  figma.currentPage.appendChild(suite)
  suite.x = Math.round(center.x - suite.width / 2)
  suite.y = Math.round(center.y - suite.height / 2)
  return suite
}

// ---------------------------------------------------------------------------
// Screen 1: Desktop Landing (1440px — Payline Hero + Floating Cards + CTA Footer)
// ---------------------------------------------------------------------------

function buildDesktopLanding(config: PluginConfig, p: Palette, fonts: FontSet): FrameNode {
  const height = config.includeFooter ? 1760 : 960
  const page = mkFrame('Desktop Landing (1440px)', {
    width: 1440,
    height,
    fills: [solid(p.white)],
    radius: 32,
    clip: true,
    effects: [cardShadow(0.08, 44, 16)],
  })

  // Black pill navbar (Payline signature)
  const nav = mkFrame('Navbar / Pill', {
    width: 1320,
    height: 64,
    layout: 'HORIZONTAL',
    align: 'SPACE_BETWEEN',
    crossAlign: 'CENTER',
    padLeft: 18,
    padRight: 10,
    radius: 999,
    fills: [solid(p.dark)],
  })
  const navLeft = mkFrame('Brand', { layout: 'HORIZONTAL', gap: 10, crossAlign: 'CENTER' })
  navLeft.appendChild(svgIcon(brandMarkSvg(rgbToHex(p.dark), rgbToHex(p.accent)), 34, 'Logo Mark'))
  navLeft.appendChild(mkText(config.brandName.toUpperCase(), 15, fonts.bold, p.white, { letterSpacing: 6 }))
  nav.appendChild(navLeft)

  const navLinks = mkFrame('Nav Links', { layout: 'HORIZONTAL', gap: 32, crossAlign: 'CENTER' })
  for (const label of ['Features', 'Workflow', 'Pricing', 'API Docs']) {
    navLinks.appendChild(mkText(label, 13, fonts.medium, hexToRgb('#D6DAE4')))
  }
  nav.appendChild(navLinks)

  const navActions = mkFrame('Actions', { layout: 'HORIZONTAL', gap: 10, crossAlign: 'CENTER' })
  const signIn = mkFrame('Sign In', {
    layout: 'HORIZONTAL',
    padX: 22,
    padY: 12,
    radius: 999,
    fills: [solid(p.dark)],
    stroke: mixRgb(p.accent, p.dark, 0.25),
    strokeWeight: 1.2,
  })
  signIn.appendChild(mkText('Sign In', 13, fonts.medium, p.white))
  const createAcc = mkFrame('Create Account', {
    layout: 'HORIZONTAL',
    padX: 24,
    padY: 12,
    radius: 999,
    fills: [solid(p.accent)],
  })
  createAcc.appendChild(mkText('Create Account', 13, fonts.semibold, p.dark))
  navActions.appendChild(signIn)
  navActions.appendChild(createAcc)
  nav.appendChild(navActions)

  page.appendChild(nav)
  nav.x = 60
  nav.y = 32

  // Hero Headline Block
  const heroCopy = mkFrame('Hero Copy', {
    width: 860,
    layout: 'VERTICAL',
    gap: 20,
    crossAlign: 'CENTER',
  })
  heroCopy.appendChild(
    mkText('Validate your startup idea\nwith real market intelligence.', 64, fonts.semibold, p.ink, {
      lineHeight: 72,
      letterSpacing: -3,
      align: 'CENTER',
      width: 860,
    })
  )
  heroCopy.appendChild(
    mkText(
      'AI-powered idea validation, SWOT, Tavily-grounded research, 9-block Business Model Canvas,\nand deterministic financial modeling — united in one crisp founder workspace.',
      16,
      fonts.regular,
      p.inkSecondary,
      { lineHeight: 25, align: 'CENTER', width: 640 }
    )
  )

  const ctaRow = mkFrame('Hero CTAs', { layout: 'HORIZONTAL', gap: 12, padTop: 6 })
  const getStarted = mkFrame('Get Started', {
    layout: 'HORIZONTAL',
    padX: 30,
    padY: 15,
    radius: 999,
    fills: [solid(p.dark)],
  })
  getStarted.appendChild(mkText('Get Started', 14, fonts.semibold, p.white))
  const learnMore = mkFrame('Learn more', {
    layout: 'HORIZONTAL',
    padX: 30,
    padY: 15,
    radius: 999,
    fills: [solid(p.white)],
    stroke: p.ink,
    strokeWeight: 1,
  })
  learnMore.appendChild(mkText('Learn more', 14, fonts.medium, p.ink))
  ctaRow.appendChild(getStarted)
  ctaRow.appendChild(learnMore)
  heroCopy.appendChild(ctaRow)

  page.appendChild(heroCopy)
  heroCopy.x = 290
  heroCopy.y = 166

  // Tablet Dashboard Preview nested below hero (Payline signature)
  const previewBezel = mkFrame('Hero Preview / Dashboard Frame', {
    width: 860,
    height: 410,
    fills: [solid(p.dark)],
    radius: 28,
    padX: 14,
    padY: 14,
    effects: [cardShadow(0.18, 48, 20)],
    clip: true,
  })
  const innerScreen = mkFrame('Dashboard Screen', {
    width: 832,
    height: 382,
    fills: [solid(p.bgCanvas)],
    radius: 18,
    layout: 'HORIZONTAL',
    clip: true,
  })

  // Mini dark sidebar inside hero preview
  const miniSide = mkFrame('Mini Sidebar', {
    width: 174,
    height: 382,
    fills: [solid(p.dark)],
    layout: 'VERTICAL',
    gap: 10,
    padX: 14,
    padY: 20,
  })
  const miniBrand = mkFrame('Mini Brand', { layout: 'HORIZONTAL', gap: 8, crossAlign: 'CENTER', padBottom: 12 })
  miniBrand.appendChild(svgIcon(brandMarkSvg(rgbToHex(p.dark), rgbToHex(p.accent)), 22, 'Mini Logo'))
  miniBrand.appendChild(mkText(config.brandName.split(' ')[0].toUpperCase(), 11, fonts.bold, p.white, { letterSpacing: 4 }))
  miniSide.appendChild(miniBrand)

  const miniNav = ['Dashboard', 'Projects', 'Validation', 'Research', 'Canvas', 'Finance']
  miniNav.forEach((item, idx) => {
    const active = idx === 0
    const row = mkFrame(`Mini Nav / ${item}`, {
      width: 146,
      layout: 'HORIZONTAL',
      gap: 8,
      padX: 12,
      padY: 9,
      radius: 10,
      crossAlign: 'CENTER',
      fills: active ? [solid(p.accent)] : [],
    })
    row.appendChild(mkText(item, 11, active ? fonts.semibold : fonts.medium, active ? p.dark : hexToRgb('#9EA5B8')))
    miniSide.appendChild(row)
  })
  innerScreen.appendChild(miniSide)

  // Mini main panel inside hero preview
  const miniMain = mkFrame('Mini Main', {
    width: 658,
    height: 382,
    layout: 'VERTICAL',
    gap: 18,
    padX: 24,
    padY: 22,
  })
  const miniHeader = mkFrame('Mini Header', {
    width: 610,
    layout: 'HORIZONTAL',
    align: 'SPACE_BETWEEN',
    crossAlign: 'CENTER',
  })
  miniHeader.appendChild(mkText(`Welcome back, ${config.userName}`, 20, fonts.semibold, p.ink))
  const userChip = mkFrame('User Chip', {
    layout: 'HORIZONTAL',
    gap: 8,
    padX: 10,
    padY: 6,
    radius: 999,
    fills: [solid(p.white)],
    stroke: p.border,
    crossAlign: 'CENTER',
  })
  const av = figma.createEllipse()
  av.resize(22, 22)
  av.fills = [solid(p.accent)]
  userChip.appendChild(av)
  userChip.appendChild(mkText('Founder Admin', 10, fonts.medium, p.ink))
  miniHeader.appendChild(userChip)
  miniMain.appendChild(miniHeader)

  // 3 KPI sparkline cards (Payline blend + StartupGen metrics)
  const kpiRow = mkFrame('KPI Row', { width: 610, layout: 'HORIZONTAL', gap: 14 })
  const kpis: Array<[string, string, string, string, string]> = [
    ['Available capital', money(config.currency, '12,48,050'), '+12.4%', '#17B26A', 'M2 24L22 18L42 20L66 11L92 14L122 6L146 8'],
    ['Projected revenue', money(config.currency, '4,83,200'), '+8.1%', '#EE46BC', 'M2 10L26 15L50 9L78 19L108 13L146 21'],
    ['Feasibility score', '86 / 100', 'Validated', '#F79009', 'M2 22L28 19L54 12L84 15L114 8L146 10'],
  ]
  for (const [label, value, delta, hex, path] of kpis) {
    const c = mkFrame(`KPI / ${label}`, {
      width: 194,
      layout: 'VERTICAL',
      gap: 8,
      padX: 14,
      padY: 14,
      radius: 14,
      fills: [solid(p.white)],
      stroke: p.border,
    })
    c.appendChild(mkText(label, 10, fonts.medium, p.inkMuted))
    const valRow = mkFrame('Value Row', { layout: 'HORIZONTAL', gap: 6, crossAlign: 'MAX' })
    valRow.appendChild(mkText(value, 18, fonts.bold, p.ink))
    valRow.appendChild(mkText(delta, 9, fonts.semibold, hexToRgb(hex)))
    c.appendChild(valRow)
    c.appendChild(svgIcon(sparklineSvg(path, hex, 162, 26), 162, 'Sparkline', 26))
    kpiRow.appendChild(c)
  }
  miniMain.appendChild(kpiRow)

  // Bottom mini chart card inside preview
  const volCard = mkFrame('Scenario Volume Card', {
    width: 610,
    height: 150,
    layout: 'VERTICAL',
    gap: 12,
    padX: 18,
    padY: 16,
    radius: 14,
    fills: [solid(p.white)],
    stroke: p.border,
  })
  volCard.appendChild(mkText('Financial scenarios — deterministic projection', 11, fonts.semibold, p.ink))
  const barWrap = mkFrame('Scenario Bars', {
    width: 574,
    height: 82,
    layout: 'HORIZONTAL',
    gap: 28,
    align: 'CENTER',
    crossAlign: 'MAX',
  })
  for (const [lbl, h, active] of [
    ['Low (0.7×)', 40, false],
    ['Medium (1.0×)', 64, true],
    ['High (1.4×)', 80, false],
  ] as Array<[string, number, boolean]>) {
    const col = mkFrame(lbl, { layout: 'VERTICAL', gap: 6, crossAlign: 'CENTER' })
    col.appendChild(
      mkFrame('Bar', {
        width: 96,
        height: h,
        radius: 10,
        fills: [solid(active ? p.accent : p.chartSoft)],
      })
    )
    col.appendChild(mkText(lbl, 10, fonts.medium, p.inkSecondary))
    barWrap.appendChild(col)
  }
  volCard.appendChild(barWrap)
  miniMain.appendChild(volCard)

  innerScreen.appendChild(miniMain)
  previewBezel.appendChild(innerScreen)
  page.appendChild(previewBezel)
  previewBezel.x = 290
  previewBezel.y = 500

  // Floating Payline-style cards around tablet preview
  if (config.includeFloatingCards) {
    const badge = mkFrame('Floating / Score Pill', {
      layout: 'HORIZONTAL',
      gap: 8,
      padX: 14,
      padY: 10,
      radius: 999,
      fills: [solid(p.white)],
      stroke: p.border,
      effects: [floatShadow()],
      crossAlign: 'CENTER',
    })
    const checkCircle = mkFrame('Icon', {
      width: 24,
      height: 24,
      radius: 999,
      fills: [solid(p.accent)],
      layout: 'HORIZONTAL',
      align: 'CENTER',
      crossAlign: 'CENTER',
    })
    checkCircle.appendChild(svgIcon(navIconSvg('check', rgbToHex(p.dark)), 14, 'Check'))
    badge.appendChild(checkCircle)
    badge.appendChild(mkText('+86 Feasibility Score', 13, fonts.semibold, p.ink))
    page.appendChild(badge)
    badge.x = 128
    badge.y = 486

    const researchCard = mkFrame('Floating / Tavily Source', {
      width: 230,
      layout: 'HORIZONTAL',
      gap: 10,
      padX: 14,
      padY: 12,
      radius: 16,
      fills: [solid(p.white)],
      stroke: p.border,
      effects: [floatShadow()],
      crossAlign: 'CENTER',
    })
    const srcDot = mkFrame('Source Icon', {
      width: 34,
      height: 34,
      radius: 10,
      fills: [solid(p.lavenderBg)],
      layout: 'HORIZONTAL',
      align: 'CENTER',
      crossAlign: 'CENTER',
    })
    srcDot.appendChild(svgIcon(navIconSvg('globe', rgbToHex(p.lavenderInk)), 18, 'Globe'))
    researchCard.appendChild(srcDot)
    const srcTxt = mkFrame('Copy', { layout: 'VERTICAL', gap: 2 })
    srcTxt.appendChild(mkText('Tavily Research', 12, fonts.semibold, p.ink))
    srcTxt.appendChild(mkText('12 verified sources cited', 10, fonts.regular, p.inkMuted))
    researchCard.appendChild(srcTxt)
    page.appendChild(researchCard)
    researchCard.x = 84
    researchCard.y = 580

    const founderCard = mkFrame('Floating / Plan Card', {
      width: 242,
      layout: 'VERTICAL',
      gap: 12,
      padX: 16,
      padY: 14,
      radius: 18,
      fills: [solid(p.white)],
      stroke: p.border,
      effects: [floatShadow()],
    })
    const fcTop = mkFrame('Top', { layout: 'HORIZONTAL', gap: 10, crossAlign: 'CENTER' })
    const fcAv = figma.createEllipse()
    fcAv.resize(36, 36)
    fcAv.fills = [solid(p.coralBg)]
    fcTop.appendChild(fcAv)
    const fcMeta = mkFrame('Meta', { layout: 'VERTICAL', gap: 2 })
    fcMeta.appendChild(mkText('FinTech SaaS MVP', 13, fonts.semibold, p.ink))
    fcMeta.appendChild(mkText('12-section business plan', 10, fonts.regular, p.inkMuted))
    fcTop.appendChild(fcMeta)
    founderCard.appendChild(fcTop)
    const fcBot = mkFrame('Bottom', { width: 210, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
    fcBot.appendChild(mkPill('Ready', p.accent, p.dark, fonts.semibold, { size: 10, padX: 10, padY: 4 }))
    fcBot.appendChild(mkText('BMC · SWOT', 10, fonts.semibold, p.inkSecondary))
    founderCard.appendChild(fcBot)
    page.appendChild(founderCard)
    founderCard.x = 104
    founderCard.y = 678

    const miniChart = mkMiniPurpleChart(p, fonts, 'Average monthly revenue')
    page.appendChild(miniChart)
    miniChart.x = 1134
    miniChart.y = 492

    const shareCard = mkFrame('Floating / Share Pitch', {
      width: 222,
      layout: 'VERTICAL',
      gap: 10,
      padX: 16,
      padY: 14,
      radius: 18,
      fills: [solid(p.white)],
      stroke: p.border,
      effects: [floatShadow()],
    })
    const avRow = mkFrame('Avatars', { width: 92, height: 30 })
    const avColors = [p.coralInk, p.lavenderInk, p.tealInk]
    avColors.forEach((col, i) => {
      const e = figma.createEllipse()
      e.resize(30, 30)
      e.fills = [solid(col)]
      e.strokes = [solid(p.white)]
      e.strokeWeight = 2
      e.x = i * 22
      e.y = 0
      avRow.appendChild(e)
    })
    shareCard.appendChild(avRow)
    const shBot = mkFrame('Share Row', { width: 190, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
    shBot.appendChild(mkText('Share pitch deck', 12, fonts.medium, p.inkSecondary))
    const shBtn = mkFrame('Share Icon', {
      width: 24,
      height: 24,
      radius: 999,
      fills: [solid(p.accent)],
      layout: 'HORIZONTAL',
      align: 'CENTER',
      crossAlign: 'CENTER',
    })
    shBtn.appendChild(svgIcon(navIconSvg('arrowUpRight', rgbToHex(p.dark)), 12, 'Arrow'))
    shBot.appendChild(shBtn)
    shareCard.appendChild(shBot)
    page.appendChild(shareCard)
    shareCard.x = 1094
    shareCard.y = 708
  }

  // Optional Electric-Lime CTA Banner + Footer (Image 0 Payline layout)
  if (config.includeFooter) {
    const banner = mkFrame('Section / Lime CTA Banner', {
      width: 1320,
      height: 360,
      fills: [limeGradient(p.accent, p.white)],
      radius: 32,
      clip: true,
    })
    const bannerCopy = mkFrame('Banner Content', {
      width: 680,
      layout: 'VERTICAL',
      gap: 16,
      crossAlign: 'CENTER',
    })
    bannerCopy.appendChild(svgIcon(brandMarkSvg(rgbToHex(p.accent), rgbToHex(p.dark)), 44, 'Banner Icon'))
    bannerCopy.appendChild(
      mkText('Ready to validate\nyour next venture?', 54, fonts.semibold, p.dark, {
        lineHeight: 60,
        letterSpacing: -2,
        align: 'CENTER',
        width: 620,
      })
    )
    bannerCopy.appendChild(
      mkText('Create a free workspace and generate your first analysis report today.', 14, fonts.regular, mixRgb(p.dark, p.inkSecondary, 0.35), {
        align: 'CENTER',
      })
    )
    const bCtas = mkFrame('CTAs', { layout: 'HORIZONTAL', gap: 12, padTop: 6 })
    const b1 = mkFrame('Create account', { layout: 'HORIZONTAL', padX: 28, padY: 13, radius: 999, fills: [solid(p.dark)] })
    b1.appendChild(mkText('Create account', 13, fonts.semibold, p.white))
    const b2 = mkFrame('Learn more', { layout: 'HORIZONTAL', padX: 28, padY: 13, radius: 999, fills: [solid(p.white)], stroke: p.dark })
    b2.appendChild(mkText('Learn more', 13, fonts.medium, p.dark))
    bCtas.appendChild(b1)
    bCtas.appendChild(b2)
    bannerCopy.appendChild(bCtas)
    banner.appendChild(bannerCopy)
    bannerCopy.x = 320
    bannerCopy.y = 44

    if (config.includeFloatingCards) {
      const leftChart = mkMiniPurpleChart(p, fonts, '6-month forecast')
      banner.appendChild(leftChart)
      leftChart.x = 56
      leftChart.y = 92

      const rightPill = mkFrame('Banner / Share Pill', {
        layout: 'HORIZONTAL',
        gap: 10,
        padX: 16,
        padY: 12,
        radius: 16,
        fills: [solid(p.white)],
        effects: [floatShadow()],
        crossAlign: 'CENTER',
      })
      rightPill.appendChild(svgIcon(navIconSvg('doc', rgbToHex(p.chart)), 20, 'Doc'))
      rightPill.appendChild(mkText('12-Section Plan Export', 12, fonts.semibold, p.ink))
      banner.appendChild(rightPill)
      rightPill.x = 1044
      rightPill.y = 110
    }

    page.appendChild(banner)
    banner.x = 60
    banner.y = 980

    // Soft footer lime glow background
    const footerBg = mkFrame('Footer / Glow', {
      width: 1440,
      height: 360,
      fills: [softGlowGradient(p.accent, p.white)],
    })
    page.appendChild(footerBg)
    footerBg.x = 0
    footerBg.y = 1400

    // Contact header row
    const contactRow = mkFrame('Footer / Contact Header', {
      width: 1320,
      layout: 'HORIZONTAL',
      align: 'SPACE_BETWEEN',
      crossAlign: 'CENTER',
    })
    contactRow.appendChild(mkText('Contact Us', 32, fonts.medium, p.ink))
    contactRow.appendChild(mkText(config.contactEmail, 32, fonts.medium, p.ink))
    page.appendChild(contactRow)
    contactRow.x = 60
    contactRow.y = 1392

    // Columns + Download card
    const cols = mkFrame('Footer / Columns', { layout: 'HORIZONTAL', gap: 84 })
    const linkGroups: Array<[string, string[]]> = [
      ['About', ['About', 'Careers', 'Press']],
      ['Product', ['Features', 'Pricing', 'API Docs']],
      ['Support', ['Help Center', 'Security', 'Contact Us']],
    ]
    for (const [heading, items] of linkGroups) {
      const col = mkFrame(heading, { layout: 'VERTICAL', gap: 12 })
      col.appendChild(mkText(heading, 15, fonts.semibold, p.ink))
      for (const item of items) {
        col.appendChild(mkText(item, 13, fonts.regular, p.inkSecondary))
      }
      cols.appendChild(col)
    }
    page.appendChild(cols)
    cols.x = 60
    cols.y = 1492

    const dlCard = mkFrame('Footer / Companion Card', {
      width: 416,
      height: 158,
      fills: [solid(p.white)],
      stroke: p.border,
      radius: 22,
      padX: 24,
      padY: 20,
      layout: 'HORIZONTAL',
      align: 'SPACE_BETWEEN',
      crossAlign: 'CENTER',
      effects: [cardShadow(0.06, 24, 8)],
    })
    const dlLeft = mkFrame('Copy', { layout: 'VERTICAL', gap: 14 })
    dlLeft.appendChild(mkText(`${config.brandName}\nresponsive companion`, 17, fonts.medium, p.ink, { lineHeight: 22 }))
    const badges = mkFrame('Platforms', { layout: 'HORIZONTAL', gap: 10 })
    for (const plat of ['iOS', 'Android']) {
      const b = mkFrame(plat, {
        layout: 'HORIZONTAL',
        gap: 6,
        padX: 12,
        padY: 8,
        radius: 999,
        fills: [solid(p.dark)],
        crossAlign: 'CENTER',
      })
      b.appendChild(svgIcon(navIconSvg('phone', '#FFFFFF'), 13, plat))
      b.appendChild(mkText(plat, 10, fonts.medium, p.white))
      badges.appendChild(b)
    }
    dlLeft.appendChild(badges)
    dlCard.appendChild(dlLeft)

    const miniPhone = mkFrame('Phone Mock', {
      width: 112,
      height: 128,
      fills: [solid(p.bgCanvas)],
      stroke: p.dark,
      strokeWeight: 4,
      radius: 18,
      layout: 'VERTICAL',
      gap: 6,
      padX: 10,
      padY: 10,
    })
    miniPhone.appendChild(mkText('Feasibility', 8, fonts.medium, p.inkMuted))
    miniPhone.appendChild(mkText('86%', 18, fonts.bold, p.dark))
    miniPhone.appendChild(mkPill('Validated', p.accent, p.dark, fonts.semibold, { size: 7, padX: 6, padY: 3 }))
    miniPhone.appendChild(mkText(money(config.currency, '4.8L / mo'), 9, fonts.semibold, p.chart))
    dlCard.appendChild(miniPhone)

    page.appendChild(dlCard)
    dlCard.x = 964
    dlCard.y = 1480

    // Bottom wordmark + legal
    const bottomRow = mkFrame('Footer / Wordmark', {
      width: 1320,
      layout: 'HORIZONTAL',
      align: 'SPACE_BETWEEN',
      crossAlign: 'MAX',
    })
    bottomRow.appendChild(mkText(config.brandName.toUpperCase(), 48, fonts.bold, p.dark, { letterSpacing: 12 }))
    bottomRow.appendChild(mkText('Privacy Policy   ·   Terms of Service   ·   © 2026 StartupGen AI', 12, fonts.regular, p.inkSecondary))
    page.appendChild(bottomRow)
    bottomRow.x = 60
    bottomRow.y = 1672
  }

  return page
}

// ---------------------------------------------------------------------------
// Screen 2: Desktop Dashboard (1440px — Eduplex Sidebar + StartupGen Workspace)
// ---------------------------------------------------------------------------

function buildDesktopDashboard(config: PluginConfig, p: Palette, fonts: FontSet): FrameNode {
  const screen = mkFrame('Desktop Dashboard (1440px)', {
    width: 1440,
    height: 920,
    fills: [solid(p.bgCanvas)],
    radius: 32,
    clip: true,
    effects: [cardShadow(0.08, 44, 16)],
    layout: 'HORIZONTAL',
  })

  // Left Dark Sidebar (Eduplex signature)
  const sidebar = mkFrame('Sidebar / Dark Navigation', {
    width: 248,
    height: 920,
    fills: [solid(p.dark)],
    layout: 'VERTICAL',
    align: 'SPACE_BETWEEN',
    padX: 18,
    padY: 24,
  })
  const sideTop = mkFrame('Top Nav', { width: 212, layout: 'VERTICAL', gap: 22 })
  const brand = mkFrame('Brand', { layout: 'HORIZONTAL', gap: 10, crossAlign: 'CENTER', padX: 6 })
  brand.appendChild(svgIcon(brandMarkSvg(rgbToHex(p.dark), rgbToHex(p.accent)), 30, 'Logo'))
  brand.appendChild(mkText(config.brandName, 16, fonts.bold, p.white))
  sideTop.appendChild(brand)

  const navList = mkFrame('Navigation', { width: 212, layout: 'VERTICAL', gap: 6 })
  const items: Array<[string, string, boolean, string?]> = [
    ['Dashboard', 'grid', true],
    ['Projects', 'folder', false],
    ['Idea Analysis', 'spark', false],
    ['Validation & SWOT', 'shield', false],
    ['Market Research', 'globe', false, '3'],
    ['Business Canvas', 'layers', false],
    ['Financial Plan', 'chart', false],
    ['Business Plan', 'doc', false],
    ['Settings', 'settings', false],
  ]
  for (const [label, icon, active, badge] of items) {
    const row = mkFrame(`Nav / ${label}`, {
      width: 212,
      height: 44,
      layout: 'HORIZONTAL',
      align: 'SPACE_BETWEEN',
      crossAlign: 'CENTER',
      padX: 14,
      radius: 14,
      fills: active ? [solid(p.accent)] : [],
    })
    const left = mkFrame('Left', { layout: 'HORIZONTAL', gap: 12, crossAlign: 'CENTER' })
    left.appendChild(
      svgIcon(navIconSvg(icon, active ? rgbToHex(p.dark) : '#9AA1B5'), 18, label)
    )
    left.appendChild(mkText(label, 13, active ? fonts.semibold : fonts.medium, active ? p.dark : hexToRgb('#B4BAC9')))
    row.appendChild(left)
    if (badge) {
      const b = mkFrame('Badge', {
        width: 20,
        height: 20,
        radius: 999,
        fills: [solid(p.coralInk)],
        layout: 'HORIZONTAL',
        align: 'CENTER',
        crossAlign: 'CENTER',
      })
      b.appendChild(mkText(badge, 10, fonts.bold, p.white))
      row.appendChild(b)
    }
    navList.appendChild(row)
  }
  sideTop.appendChild(navList)
  sidebar.appendChild(sideTop)

  // Bottom Lime Promo Card (Eduplex signature)
  const promo = mkFrame('Sidebar / Lime Promo Card', {
    width: 212,
    layout: 'VERTICAL',
    gap: 12,
    padX: 18,
    padY: 18,
    radius: 22,
    fills: [solid(p.accent)],
  })
  const promoTop = mkFrame('Top Row', { width: 176, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  promoTop.appendChild(mkText('AI READY', 10, fonts.bold, p.dark, { letterSpacing: 6 }))
  const arrowCircle = mkFrame('Arrow', {
    width: 30,
    height: 30,
    radius: 999,
    fills: [solid(p.white)],
    layout: 'HORIZONTAL',
    align: 'CENTER',
    crossAlign: 'CENTER',
  })
  arrowCircle.appendChild(svgIcon(navIconSvg('arrowUpRight', rgbToHex(p.dark)), 14, 'Go'))
  promoTop.appendChild(arrowCircle)
  promo.appendChild(promoTop)
  promo.appendChild(mkText('Export your\n12-section plan', 15, fonts.semibold, p.dark, { lineHeight: 20 }))
  promo.appendChild(mkText('Includes verified citations & deterministic financials.', 10, fonts.regular, mixRgb(p.dark, p.inkSecondary, 0.35), { width: 172 }))
  sidebar.appendChild(promo)

  screen.appendChild(sidebar)

  // Right Workspace Container
  const workspace = mkFrame('Workspace Content', {
    width: 1192,
    height: 920,
    layout: 'VERTICAL',
    gap: 22,
    padX: 30,
    padY: 26,
  })

  // Top Greeting + Search Bar + Avatar
  const topBar = mkFrame('Top Bar', {
    width: 1132,
    height: 48,
    layout: 'HORIZONTAL',
    align: 'SPACE_BETWEEN',
    crossAlign: 'CENTER',
  })
  topBar.appendChild(mkText(`Welcome back, ${config.userName}`, 28, fonts.semibold, p.ink))
  const topRight = mkFrame('Tools', { layout: 'HORIZONTAL', gap: 12, crossAlign: 'CENTER' })
  const search = mkFrame('Search Pill', {
    width: 280,
    height: 42,
    layout: 'HORIZONTAL',
    gap: 8,
    padX: 16,
    radius: 999,
    fills: [solid(p.white)],
    stroke: p.border,
    crossAlign: 'CENTER',
  })
  search.appendChild(svgIcon(navIconSvg('search', rgbToHex(p.inkMuted)), 16, 'Search'))
  search.appendChild(mkText('Search projects, reports...', 12, fonts.regular, p.inkMuted))
  topRight.appendChild(search)

  const bellBtn = mkFrame('Notifications', {
    width: 42,
    height: 42,
    radius: 999,
    fills: [solid(p.white)],
    stroke: p.border,
    layout: 'HORIZONTAL',
    align: 'CENTER',
    crossAlign: 'CENTER',
  })
  bellBtn.appendChild(svgIcon(navIconSvg('bell', rgbToHex(p.ink)), 18, 'Bell'))
  topRight.appendChild(bellBtn)

  const avatar = figma.createEllipse()
  avatar.resize(42, 42)
  avatar.fills = [solid(p.lavenderInk)]
  avatar.strokes = [solid(p.white)]
  avatar.strokeWeight = 2
  topRight.appendChild(avatar)
  topBar.appendChild(topRight)
  workspace.appendChild(topBar)

  // Two-column body (Center 772px + Right Rail 336px)
  const body = mkFrame('Dashboard Grid', { width: 1132, layout: 'HORIZONTAL', gap: 24 })

  const centerCol = mkFrame('Center Column', { width: 772, layout: 'VERTICAL', gap: 22 })

  // 3-up Module / Feature Cards (Eduplex "New Courses" adapted for StartupGen modules)
  const modulesHead = mkFrame('Section Header', { width: 772, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  modulesHead.appendChild(mkText('Active Startup Modules', 17, fonts.semibold, p.ink))
  modulesHead.appendChild(mkText('View All', 12, fonts.medium, p.inkSecondary))
  centerCol.appendChild(modulesHead)

  const modulesRow = mkFrame('Module Cards Row', { width: 772, layout: 'HORIZONTAL', gap: 16 })
  const moduleData: Array<[string, string, string, string, string, RGB, RGB]> = [
    ['Idea Validation', '86 / 100 score', 'Status', 'Validated', 'spark', p.coralBg, p.coralInk],
    ['Market Research', '12 cited URLs', 'Provider', 'Tavily Live', 'globe', p.mintBg, p.mintInk],
    ['Financial Plan', money(config.currency, '4.8L / mo'), 'Model', 'Deterministic', 'chart', p.lavenderBg, p.lavenderInk],
  ]
  for (const [title, sub, metaLbl, metaVal, icon, bg, fg] of moduleData) {
    const c = mkFrame(`Module / ${title}`, {
      width: 246,
      layout: 'VERTICAL',
      gap: 16,
      padX: 18,
      padY: 18,
      radius: 20,
      fills: [solid(p.white)],
      stroke: p.border,
      effects: [cardShadow(0.03, 14, 4)],
    })
    const top = mkFrame('Header', { layout: 'HORIZONTAL', gap: 12, crossAlign: 'CENTER' })
    const ico = mkFrame('Icon', {
      width: 44,
      height: 44,
      radius: 14,
      fills: [solid(bg)],
      layout: 'HORIZONTAL',
      align: 'CENTER',
      crossAlign: 'CENTER',
    })
    ico.appendChild(svgIcon(navIconSvg(icon, rgbToHex(fg)), 20, icon))
    top.appendChild(ico)
    const copy = mkFrame('Copy', { layout: 'VERTICAL', gap: 2 })
    copy.appendChild(mkText(title, 14, fonts.semibold, p.ink))
    copy.appendChild(mkText(sub, 11, fonts.regular, p.inkMuted))
    top.appendChild(copy)
    c.appendChild(top)

    const meta = mkFrame('Meta', { width: 210, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN' })
    const mLeft = mkFrame('L', { layout: 'VERTICAL', gap: 2 })
    mLeft.appendChild(mkText(metaLbl, 10, fonts.regular, p.inkMuted))
    mLeft.appendChild(mkText(metaVal, 12, fonts.semibold, p.ink))
    const mRight = mkFrame('R', { layout: 'VERTICAL', gap: 2, crossAlign: 'MAX' })
    mRight.appendChild(mkText('API', 10, fonts.regular, p.inkMuted))
    mRight.appendChild(mkText('Saved', 12, fonts.semibold, p.tealInk))
    meta.appendChild(mLeft)
    meta.appendChild(mRight)
    c.appendChild(meta)
    modulesRow.appendChild(c)
  }
  centerCol.appendChild(modulesRow)

  // Middle Row: Slim Bar Chart (Eduplex "Hours Activity") + Recent Activity ("Daily Schedule")
  const midRow = mkFrame('Analytics Row', { width: 772, layout: 'HORIZONTAL', gap: 18 })

  const activityCard = mkFrame('Card / Revenue & Scenario Activity', {
    width: 442,
    height: 302,
    fills: [solid(p.white)],
    stroke: p.border,
    radius: 22,
    padX: 22,
    padY: 20,
    effects: [cardShadow(0.03, 14, 4)],
  })
  const actHead = mkFrame('Header', { width: 398, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  actHead.appendChild(mkText('Scenario Revenue', 16, fonts.semibold, p.ink))
  actHead.appendChild(mkPill('Monthly ▾', p.bgCanvas, p.inkSecondary, fonts.medium, { size: 11, padX: 12, padY: 6, stroke: p.border }))
  activityCard.appendChild(actHead)
  actHead.x = 22
  actHead.y = 20

  const deltaTxt = mkText('↗ +14% projected uplift vs baseline', 11, fonts.medium, p.tealInk)
  activityCard.appendChild(deltaTxt)
  deltaTxt.x = 22
  deltaTxt.y = 50

  // Horizontal grid lines + slim dark/lime bars
  const days = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
  const heights = [96, 118, 62, 166, 134, 44, 112]
  const barArea = mkFrame('Bar Chart', {
    width: 398,
    height: 196,
    layout: 'HORIZONTAL',
    align: 'SPACE_BETWEEN',
    crossAlign: 'MAX',
    padX: 12,
  })
  days.forEach((d, idx) => {
    const active = idx === 3
    const col = mkFrame(d, { layout: 'VERTICAL', gap: 10, crossAlign: 'CENTER' })
    col.appendChild(
      mkFrame(`Bar ${d}`, {
        width: 10,
        height: heights[idx],
        radius: 999,
        fills: [solid(active ? p.accent : p.dark)],
      })
    )
    col.appendChild(mkText(d, 10, active ? fonts.semibold : fonts.medium, active ? p.ink : p.inkMuted))
    barArea.appendChild(col)
  })
  activityCard.appendChild(barArea)
  barArea.x = 22
  barArea.y = 86

  // Dark floating tooltip on lime bar (Eduplex signature)
  const tooltip = mkFrame('Tooltip', {
    layout: 'VERTICAL',
    gap: 2,
    padX: 12,
    padY: 8,
    radius: 10,
    fills: [solid(p.dark)],
    effects: [floatShadow()],
  })
  tooltip.appendChild(mkText(money(config.currency, '4.83L / mo'), 11, fonts.bold, p.accent))
  tooltip.appendChild(mkText('Medium · Break-even ok', 9, fonts.regular, hexToRgb('#CBD1E0')))
  activityCard.appendChild(tooltip)
  tooltip.x = 236
  tooltip.y = 82
  midRow.appendChild(activityCard)

  // Daily Workflow / Recent Activity card
  const schedCard = mkFrame('Card / Recent Activity', {
    width: 312,
    height: 302,
    fills: [solid(p.white)],
    stroke: p.border,
    radius: 22,
    padX: 20,
    padY: 20,
    layout: 'VERTICAL',
    gap: 14,
    effects: [cardShadow(0.03, 14, 4)],
  })
  schedCard.appendChild(mkText('Workflow Timeline', 16, fonts.semibold, p.ink))
  const timeline: Array<[string, string, string, RGB, RGB]> = [
    ['Idea Analysis', 'Score: 86/100 · saved', 'spark', p.coralBg, p.coralInk],
    ['SWOT Matrix', '4 quadrants generated', 'layers', p.lavenderBg, p.lavenderInk],
    ['Competitor Scan', '5 rivals benchmarked', 'globe', p.mintBg, p.mintInk],
    ['Financial Plan', '3 scenarios computed', 'chart', p.amberBg, p.amberInk],
  ]
  for (const [title, sub, icoName, bg, fg] of timeline) {
    const row = mkFrame(`Item / ${title}`, {
      width: 272,
      layout: 'HORIZONTAL',
      align: 'SPACE_BETWEEN',
      crossAlign: 'CENTER',
      padY: 4,
    })
    const l = mkFrame('L', { layout: 'HORIZONTAL', gap: 12, crossAlign: 'CENTER' })
    const iconBox = mkFrame('Icon', {
      width: 38,
      height: 38,
      radius: 12,
      fills: [solid(bg)],
      layout: 'HORIZONTAL',
      align: 'CENTER',
      crossAlign: 'CENTER',
    })
    iconBox.appendChild(svgIcon(navIconSvg(icoName, rgbToHex(fg)), 18, icoName))
    l.appendChild(iconBox)
    const tx = mkFrame('Copy', { layout: 'VERTICAL', gap: 2 })
    tx.appendChild(mkText(title, 12, fonts.semibold, p.ink))
    tx.appendChild(mkText(sub, 10, fonts.regular, p.inkMuted))
    l.appendChild(tx)
    row.appendChild(l)
    row.appendChild(svgIcon(navIconSvg('arrowRight', rgbToHex(p.inkMuted)), 14, 'Next'))
    schedCard.appendChild(row)
  }
  midRow.appendChild(schedCard)
  centerCol.appendChild(midRow)

  // Bottom Section: Projects You're Building (Eduplex "Course You're Taking" with progress rings)
  const projHead = mkFrame('Projects Header', { width: 772, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  projHead.appendChild(mkText('Your Startup Projects', 17, fonts.semibold, p.ink))
  const projTools = mkFrame('Tools', { layout: 'HORIZONTAL', gap: 8, crossAlign: 'CENTER' })
  projTools.appendChild(mkPill('Active ▾', p.white, p.inkSecondary, fonts.medium, { size: 11, padX: 12, padY: 6, stroke: p.border }))
  const addBtn = mkFrame('Add Project', {
    width: 28,
    height: 28,
    radius: 999,
    fills: [solid(p.accent)],
    layout: 'HORIZONTAL',
    align: 'CENTER',
    crossAlign: 'CENTER',
  })
  addBtn.appendChild(svgIcon(navIconSvg('plus', rgbToHex(p.dark)), 14, 'Add'))
  projTools.appendChild(addBtn)
  projHead.appendChild(projTools)
  centerCol.appendChild(projHead)

  const projectRows: Array<[string, string, string, number, RGB, RGB]> = [
    ['FinTech SaaS MVP', 'Validated · INR · 6/8 reports ready', 'Updated 2h ago', 0.75, p.lavenderBg, p.lavenderInk],
    ['EcoCart D2C Platform', 'Analyzing · INR · Research running', 'Updated 1d ago', 0.45, p.coralBg, p.coralInk],
  ]
  for (const [title, sub, meta, ratio, bg, fg] of projectRows) {
    const row = mkFrame(`Project / ${title}`, {
      width: 772,
      layout: 'HORIZONTAL',
      align: 'SPACE_BETWEEN',
      crossAlign: 'CENTER',
      padX: 18,
      padY: 14,
      radius: 18,
      fills: [solid(p.white)],
      stroke: p.border,
      effects: [cardShadow(0.03, 12, 4)],
    })
    const left = mkFrame('Left', { layout: 'HORIZONTAL', gap: 14, crossAlign: 'CENTER' })
    const ico = mkFrame('Icon', {
      width: 42,
      height: 42,
      radius: 14,
      fills: [solid(bg)],
      layout: 'HORIZONTAL',
      align: 'CENTER',
      crossAlign: 'CENTER',
    })
    ico.appendChild(svgIcon(navIconSvg('folder', rgbToHex(fg)), 19, 'Folder'))
    left.appendChild(ico)
    const tx = mkFrame('Copy', { layout: 'VERTICAL', gap: 2 })
    tx.appendChild(mkText(title, 13, fonts.semibold, p.ink))
    tx.appendChild(mkText(sub, 11, fonts.regular, p.inkMuted))
    left.appendChild(tx)
    row.appendChild(left)

    const mid = mkFrame('Updated', { layout: 'VERTICAL', gap: 2 })
    mid.appendChild(mkText('Pipeline', 10, fonts.regular, p.inkMuted))
    mid.appendChild(mkText(meta, 12, fonts.semibold, p.ink))
    row.appendChild(mid)

    const prog = mkFrame('Progress', { layout: 'HORIZONTAL', gap: 10, crossAlign: 'CENTER' })
    prog.appendChild(mkRing(ratio, p.tealInk, p.border, 32))
    prog.appendChild(mkText(`${Math.round(ratio * 100)}%`, 13, fonts.semibold, p.ink))
    row.appendChild(prog)

    centerCol.appendChild(row)
  }

  body.appendChild(centerCol)

  // Right Rail (Dark Pro Card + Calendar + Checklist with pastel pills)
  const rightCol = mkFrame('Right Rail', { width: 336, layout: 'VERTICAL', gap: 20 })

  // Dark Promo Card (Eduplex "Go Premium")
  const proCard = mkFrame('Card / Generate Full Plan', {
    width: 336,
    height: 162,
    fills: [solid(p.dark)],
    radius: 22,
    padX: 22,
    padY: 22,
    layout: 'VERTICAL',
    align: 'SPACE_BETWEEN',
  })
  const proTxt = mkFrame('Copy', { layout: 'VERTICAL', gap: 6 })
  proTxt.appendChild(mkText('Business Plan AI', 18, fonts.semibold, p.white))
  proTxt.appendChild(
    mkText('Synthesize all saved upstream reports\ninto a 12-section investor plan.', 11, fonts.regular, hexToRgb('#B8BECE'), {
      lineHeight: 16,
      width: 240,
    })
  )
  proCard.appendChild(proTxt)
  const proBtn = mkFrame('CTA', {
    layout: 'HORIZONTAL',
    padX: 18,
    padY: 10,
    radius: 999,
    fills: [solid(p.accent)],
  })
  proBtn.appendChild(mkText('Generate Plan', 12, fonts.semibold, p.dark))
  proCard.appendChild(proBtn)
  rightCol.appendChild(proCard)

  // Compact Month Calendar (Eduplex style)
  const cal = mkFrame('Card / Milestone Calendar', {
    width: 336,
    layout: 'VERTICAL',
    gap: 14,
    padX: 20,
    padY: 18,
    radius: 22,
    fills: [solid(p.white)],
    stroke: p.border,
    effects: [cardShadow(0.03, 14, 4)],
  })
  const calHead = mkFrame('Header', { width: 296, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  calHead.appendChild(mkText('‹', 16, fonts.semibold, p.inkSecondary))
  calHead.appendChild(mkText('December, 2026', 13, fonts.semibold, p.ink))
  calHead.appendChild(mkText('›', 16, fonts.semibold, p.inkSecondary))
  cal.appendChild(calHead)

  const dowRow = mkFrame('Days', { width: 296, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN' })
  for (const d of ['S', 'M', 'T', 'W', 'T', 'F', 'S']) {
    const cell = mkFrame(d, { width: 32, height: 22, layout: 'HORIZONTAL', align: 'CENTER', crossAlign: 'CENTER' })
    cell.appendChild(mkText(d, 10, fonts.semibold, p.inkMuted))
    dowRow.appendChild(cell)
  }
  cal.appendChild(dowRow)

  const weeks = [
    ['29', '30', '1', '2', '3', '4', '5'],
    ['6', '7', '8', '9', '10', '11', '12'],
    ['13', '14', '15', '16', '17', '18', '19'],
    ['20', '21', '22', '23', '24', '25', '26'],
    ['27', '28', '29', '30', '31', '1', '2'],
  ]
  weeks.forEach((wk, wi) => {
    const wRow = mkFrame(`Week ${wi + 1}`, { width: 296, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN' })
    wk.forEach((day, di) => {
      const isActive = wi === 3 && di === 4 // Dec 24
      const muted = (wi === 0 && Number(day) > 10) || (wi === 4 && Number(day) < 10)
      const cell = mkFrame(day, {
        width: 30,
        height: 30,
        radius: 999,
        fills: isActive ? [solid(p.accent)] : [],
        layout: 'HORIZONTAL',
        align: 'CENTER',
        crossAlign: 'CENTER',
      })
      cell.appendChild(
        mkText(
          day,
          11,
          isActive ? fonts.bold : fonts.medium,
          isActive ? p.dark : muted ? p.inkMuted : p.ink
        )
      )
      wRow.appendChild(cell)
    })
    cal.appendChild(wRow)
  })
  rightCol.appendChild(cal)

  // Milestones / Tasks with pastel status pills (Eduplex "Assignments")
  const tasksHead = mkFrame('Tasks Head', { width: 336, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  tasksHead.appendChild(mkText('Report Pipeline', 16, fonts.semibold, p.ink))
  const addTask = mkFrame('Add', {
    width: 26,
    height: 26,
    radius: 999,
    fills: [solid(p.accent)],
    layout: 'HORIZONTAL',
    align: 'CENTER',
    crossAlign: 'CENTER',
  })
  addTask.appendChild(svgIcon(navIconSvg('plus', rgbToHex(p.dark)), 13, 'Add'))
  tasksHead.appendChild(addTask)
  rightCol.appendChild(tasksHead)

  const tasks: Array<[string, string, string, RGB, RGB]> = [
    ['Validate Market Fit', 'POST /analysis/validate', 'In progress', p.lavenderBg, p.lavenderInk],
    ['Competitor Matrix', '5 sources verified', 'Completed', p.mintBg, p.mintInk],
    ['12-Section Plan', 'Awaiting canvas review', 'Upcoming', p.amberBg, p.amberInk],
  ]
  for (const [title, sub, status, bg, fg] of tasks) {
    const row = mkFrame(`Task / ${title}`, {
      width: 336,
      layout: 'HORIZONTAL',
      align: 'SPACE_BETWEEN',
      crossAlign: 'CENTER',
      padX: 16,
      padY: 14,
      radius: 16,
      fills: [solid(p.white)],
      stroke: p.border,
      effects: [cardShadow(0.02, 10, 3)],
    })
    const tx = mkFrame('Copy', { layout: 'VERTICAL', gap: 2 })
    tx.appendChild(mkText(title, 12, fonts.semibold, p.ink))
    tx.appendChild(mkText(sub, 10, fonts.regular, p.inkMuted))
    row.appendChild(tx)
    row.appendChild(mkPill(status, bg, fg, fonts.semibold, { size: 10, padX: 10, padY: 5 }))
    rightCol.appendChild(row)
  }

  body.appendChild(rightCol)
  workspace.appendChild(body)
  screen.appendChild(workspace)
  return screen
}

// ---------------------------------------------------------------------------
// Screen 3: Tablet Workspace (834px — Adaptive Icon Rail + 2-Column Layout)
// ---------------------------------------------------------------------------

function buildTabletWorkspace(config: PluginConfig, p: Palette, fonts: FontSet): FrameNode {
  const screen = mkFrame('Tablet Workspace (834px)', {
    width: 834,
    height: 1080,
    fills: [solid(p.bgCanvas)],
    radius: 30,
    clip: true,
    effects: [cardShadow(0.08, 40, 14)],
    layout: 'HORIZONTAL',
  })

  // Collapsed Icon Rail (responsive adaptation of Eduplex sidebar)
  const rail = mkFrame('Sidebar / Icon Rail', {
    width: 78,
    height: 1080,
    fills: [solid(p.dark)],
    layout: 'VERTICAL',
    align: 'SPACE_BETWEEN',
    crossAlign: 'CENTER',
    padY: 24,
  })
  const railTop = mkFrame('Icons', { layout: 'VERTICAL', gap: 16, crossAlign: 'CENTER' })
  railTop.appendChild(svgIcon(brandMarkSvg(rgbToHex(p.dark), rgbToHex(p.accent)), 34, 'Logo'))
  const railIcons: Array<[string, boolean]> = [
    ['grid', true],
    ['folder', false],
    ['spark', false],
    ['globe', false],
    ['layers', false],
    ['chart', false],
    ['doc', false],
  ]
  for (const [icon, active] of railIcons) {
    const btn = mkFrame(`Rail / ${icon}`, {
      width: 44,
      height: 44,
      radius: 14,
      fills: active ? [solid(p.accent)] : [],
      layout: 'HORIZONTAL',
      align: 'CENTER',
      crossAlign: 'CENTER',
    })
    btn.appendChild(svgIcon(navIconSvg(icon, active ? rgbToHex(p.dark) : '#9AA1B5'), 19, icon))
    railTop.appendChild(btn)
  }
  rail.appendChild(railTop)
  rail.appendChild(svgIcon(navIconSvg('settings', '#9AA1B5'), 20, 'Settings'))
  screen.appendChild(rail)

  // Main Tablet Content
  const main = mkFrame('Tablet Main', {
    width: 756,
    height: 1080,
    layout: 'VERTICAL',
    gap: 22,
    padX: 28,
    padY: 26,
  })
  const header = mkFrame('Header', { width: 700, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  header.appendChild(mkText(`Welcome back, ${config.userName}`, 24, fonts.semibold, p.ink))
  const search = mkFrame('Search', {
    width: 220,
    height: 40,
    layout: 'HORIZONTAL',
    gap: 8,
    padX: 14,
    radius: 999,
    fills: [solid(p.white)],
    stroke: p.border,
    crossAlign: 'CENTER',
  })
  search.appendChild(svgIcon(navIconSvg('search', rgbToHex(p.inkMuted)), 15, 'Search'))
  search.appendChild(mkText('Search...', 12, fonts.regular, p.inkMuted))
  header.appendChild(search)
  main.appendChild(header)

  // 2-up KPI hero band blending Payline lime + dark surface
  const heroBand = mkFrame('Summary Band', { width: 700, layout: 'HORIZONTAL', gap: 18 })
  const limeCard = mkFrame('Card / Validation Score', {
    width: 341,
    height: 152,
    fills: [limeGradient(p.accent, p.white)],
    radius: 22,
    padX: 22,
    padY: 22,
    layout: 'VERTICAL',
    align: 'SPACE_BETWEEN',
  })
  limeCard.appendChild(mkText('Idea Validation Score', 13, fonts.semibold, p.dark))
  const scoreRow = mkFrame('Score', { width: 297, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'MAX' })
  scoreRow.appendChild(mkText('86 / 100', 38, fonts.bold, p.dark))
  scoreRow.appendChild(mkPill('Strong Fit', p.dark, p.accent, fonts.semibold, { size: 11, padX: 12, padY: 6 }))
  limeCard.appendChild(scoreRow)
  heroBand.appendChild(limeCard)

  const darkCard = mkFrame('Card / Monthly Projection', {
    width: 341,
    height: 152,
    fills: [solid(p.dark)],
    radius: 22,
    padX: 22,
    padY: 22,
    layout: 'VERTICAL',
    align: 'SPACE_BETWEEN',
  })
  darkCard.appendChild(mkText('Projected Monthly Revenue', 13, fonts.medium, hexToRgb('#B8BECE')))
  const revRow = mkFrame('Rev', { width: 297, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'MAX' })
  revRow.appendChild(mkText(money(config.currency, '4.83L'), 38, fonts.bold, p.white))
  revRow.appendChild(mkText('+14.2%', 13, fonts.semibold, p.accent))
  darkCard.appendChild(revRow)
  heroBand.appendChild(darkCard)
  main.appendChild(heroBand)

  // Chart card full width
  const chartCard = mkFrame('Card / Scenario Comparison', {
    width: 700,
    layout: 'VERTICAL',
    gap: 16,
    padX: 22,
    padY: 20,
    radius: 22,
    fills: [solid(p.white)],
    stroke: p.border,
  })
  const chTop = mkFrame('Top', { width: 656, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  chTop.appendChild(mkText('Financial Scenarios (Deterministic)', 16, fonts.semibold, p.ink))
  chTop.appendChild(mkPill(`${config.currency} · Monthly`, p.bgCanvas, p.inkSecondary, fonts.medium, { size: 11, stroke: p.border }))
  chartCard.appendChild(chTop)

  const bars = mkFrame('Bars', { width: 656, height: 150, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'MAX', padX: 24 })
  for (const [lbl, h, col] of [
    ['Apr', 64, p.dark],
    ['May', 92, p.dark],
    ['Jun', 76, p.chart],
    ['Jul', 138, p.accent],
    ['Aug', 110, p.dark],
    ['Sep', 124, p.chart],
  ] as Array<[string, number, RGB]>) {
    const c = mkFrame(lbl, { layout: 'VERTICAL', gap: 8, crossAlign: 'CENTER' })
    c.appendChild(mkFrame('Bar', { width: 28, height: h, radius: 999, fills: [solid(col)] }))
    c.appendChild(mkText(lbl, 11, fonts.medium, p.inkMuted))
    bars.appendChild(c)
  }
  chartCard.appendChild(bars)
  main.appendChild(chartCard)

  // 2-Column Lower Grid: Projects + Pipeline
  const lower = mkFrame('Lower Grid', { width: 700, layout: 'HORIZONTAL', gap: 18 })
  const leftList = mkFrame('Projects', {
    width: 341,
    layout: 'VERTICAL',
    gap: 12,
    padX: 18,
    padY: 18,
    radius: 20,
    fills: [solid(p.white)],
    stroke: p.border,
  })
  leftList.appendChild(mkText('Active Projects', 15, fonts.semibold, p.ink))
  for (const [name, meta, ratio] of [
    ['FinTech SaaS MVP', '6/8 reports ready', 0.75],
    ['EcoCart D2C', 'Research in progress', 0.45],
    ['LocalHealth AI', 'Draft · awaiting analysis', 0.2],
  ] as Array<[string, string, number]>) {
    const r = mkFrame(name, { width: 305, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER', padY: 6 })
    const tx = mkFrame('Copy', { layout: 'VERTICAL', gap: 2 })
    tx.appendChild(mkText(name, 13, fonts.semibold, p.ink))
    tx.appendChild(mkText(meta, 10, fonts.regular, p.inkMuted))
    r.appendChild(tx)
    r.appendChild(mkRing(ratio, p.tealInk, p.border, 30))
    leftList.appendChild(r)
  }
  lower.appendChild(leftList)

  const rightList = mkFrame('Pipeline', {
    width: 341,
    layout: 'VERTICAL',
    gap: 12,
    padX: 18,
    padY: 18,
    radius: 20,
    fills: [solid(p.white)],
    stroke: p.border,
  })
  rightList.appendChild(mkText('Report Pipeline', 15, fonts.semibold, p.ink))
  for (const [name, status, bg, fg] of [
    ['Idea Validation', 'Completed', p.mintBg, p.mintInk],
    ['Tavily Research', 'In progress', p.lavenderBg, p.lavenderInk],
    ['Business Plan', 'Upcoming', p.amberBg, p.amberInk],
  ] as Array<[string, string, RGB, RGB]>) {
    const r = mkFrame(name, { width: 305, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER', padY: 8 })
    r.appendChild(mkText(name, 12, fonts.semibold, p.ink))
    r.appendChild(mkPill(status, bg, fg, fonts.semibold, { size: 10, padX: 10, padY: 4 }))
    rightList.appendChild(r)
  }
  lower.appendChild(rightList)
  main.appendChild(lower)

  // Compact responsive CTA bar
  const cta = mkFrame('Tablet CTA', {
    width: 700,
    layout: 'HORIZONTAL',
    align: 'SPACE_BETWEEN',
    crossAlign: 'CENTER',
    padX: 24,
    padY: 20,
    radius: 22,
    fills: [solid(p.dark)],
  })
  const cTxt = mkFrame('Copy', { layout: 'VERTICAL', gap: 3 })
  cTxt.appendChild(mkText('Ready to export your pitch plan?', 16, fonts.semibold, p.white))
  cTxt.appendChild(mkText('Combines saved SWOT, research citations, and deterministic finance.', 11, fonts.regular, hexToRgb('#B4BAC9')))
  cta.appendChild(cTxt)
  const cBtn = mkFrame('Export', { layout: 'HORIZONTAL', padX: 20, padY: 11, radius: 999, fills: [solid(p.accent)] })
  cBtn.appendChild(mkText('Export Plan', 12, fonts.semibold, p.dark))
  cta.appendChild(cBtn)
  main.appendChild(cta)

  screen.appendChild(main)
  return screen
}

// ---------------------------------------------------------------------------
// Screen 4: Mobile Companion (390px — Payline Lime Cards + Floating Pill Nav)
// ---------------------------------------------------------------------------

function buildMobileCompanion(config: PluginConfig, p: Palette, fonts: FontSet): FrameNode {
  const screen = mkFrame('Mobile Companion (390px)', {
    width: 390,
    height: 844,
    fills: [solid(p.bgCanvas)],
    radius: 40,
    clip: true,
    effects: [cardShadow(0.12, 36, 14)],
    layout: 'VERTICAL',
    align: 'SPACE_BETWEEN',
    padX: 20,
    padTop: 22,
    padBottom: 18,
  })

  const content = mkFrame('Content', { width: 350, layout: 'VERTICAL', gap: 18 })

  // Mobile Header
  const top = mkFrame('Header', { width: 350, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  const brand = mkFrame('Brand', { layout: 'HORIZONTAL', gap: 8, crossAlign: 'CENTER' })
  brand.appendChild(svgIcon(brandMarkSvg(rgbToHex(p.dark), rgbToHex(p.accent)), 30, 'Logo'))
  const bt = mkFrame('Text', { layout: 'VERTICAL', gap: 1 })
  bt.appendChild(mkText(`Hi, ${config.userName}`, 16, fonts.semibold, p.ink))
  bt.appendChild(mkText('FinTech SaaS MVP', 10, fonts.regular, p.inkMuted))
  brand.appendChild(bt)
  top.appendChild(brand)
  const bell = mkFrame('Bell', {
    width: 38,
    height: 38,
    radius: 999,
    fills: [solid(p.white)],
    stroke: p.border,
    layout: 'HORIZONTAL',
    align: 'CENTER',
    crossAlign: 'CENTER',
  })
  bell.appendChild(svgIcon(navIconSvg('bell', rgbToHex(p.ink)), 17, 'Bell'))
  top.appendChild(bell)
  content.appendChild(top)

  // Electric Lime Hero Summary Card
  const heroCard = mkFrame('Card / Feasibility Hero', {
    width: 350,
    fills: [limeGradient(p.accent, p.white)],
    radius: 24,
    padX: 20,
    padY: 20,
    layout: 'VERTICAL',
    gap: 14,
  })
  const hcTop = mkFrame('Top', { width: 310, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER' })
  hcTop.appendChild(mkText('Feasibility & Forecast', 12, fonts.semibold, p.dark))
  hcTop.appendChild(mkPill('Validated', p.dark, p.accent, fonts.semibold, { size: 10, padX: 10, padY: 4 }))
  heroCard.appendChild(hcTop)

  const hcMid = mkFrame('Numbers', { width: 310, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'MAX' })
  hcMid.appendChild(mkText('86 / 100', 36, fonts.bold, p.dark))
  const hcRev = mkFrame('Rev', { layout: 'VERTICAL', gap: 1, crossAlign: 'MAX' })
  hcRev.appendChild(mkText('Monthly rev', 10, fonts.regular, mixRgb(p.dark, p.inkSecondary, 0.3)))
  hcRev.appendChild(mkText(money(config.currency, '4.83L'), 15, fonts.bold, p.dark))
  hcMid.appendChild(hcRev)
  heroCard.appendChild(hcMid)

  const quickRow = mkFrame('Quick Actions', { width: 310, layout: 'HORIZONTAL', gap: 10 })
  const q1 = mkFrame('Run Analysis', {
    width: 150,
    layout: 'HORIZONTAL',
    align: 'CENTER',
    crossAlign: 'CENTER',
    padY: 11,
    radius: 999,
    fills: [solid(p.dark)],
  })
  q1.appendChild(mkText('Run Analysis', 12, fonts.semibold, p.white))
  const q2 = mkFrame('View Plan', {
    width: 150,
    layout: 'HORIZONTAL',
    align: 'CENTER',
    crossAlign: 'CENTER',
    padY: 11,
    radius: 999,
    fills: [solid(p.white)],
  })
  q2.appendChild(mkText('View Plan', 12, fonts.semibold, p.dark))
  quickRow.appendChild(q1)
  quickRow.appendChild(q2)
  heroCard.appendChild(quickRow)
  content.appendChild(heroCard)

  // Compact KPI pair
  const kpiPair = mkFrame('KPI Pair', { width: 350, layout: 'HORIZONTAL', gap: 12 })
  for (const [lbl, val, sub, col] of [
    ['Available capital', money(config.currency, '12.4L'), 'After setup costs', p.tealInk],
    ['Break-even', '184 units', 'Monthly target', p.chart],
  ] as Array<[string, string, string, RGB]>) {
    const k = mkFrame(lbl, {
      width: 169,
      layout: 'VERTICAL',
      gap: 4,
      padX: 16,
      padY: 14,
      radius: 18,
      fills: [solid(p.white)],
      stroke: p.border,
    })
    k.appendChild(mkText(lbl, 10, fonts.medium, p.inkMuted))
    k.appendChild(mkText(val, 20, fonts.bold, p.ink))
    k.appendChild(mkText(sub, 10, fonts.medium, col))
    kpiPair.appendChild(k)
  }
  content.appendChild(kpiPair)

  // Mini Scenario Bars
  const scCard = mkFrame('Card / Monthly Scenarios', {
    width: 350,
    layout: 'VERTICAL',
    gap: 12,
    padX: 18,
    padY: 16,
    radius: 20,
    fills: [solid(p.white)],
    stroke: p.border,
  })
  scCard.appendChild(mkText('Revenue scenarios', 13, fonts.semibold, p.ink))
  const sBars = mkFrame('Bars', { width: 314, height: 84, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'MAX', padX: 8 })
  for (const [lbl, h, col] of [
    ['Low', 36, p.chartSoft],
    ['Base', 58, p.dark],
    ['Mid', 76, p.accent],
    ['High', 68, p.chart],
  ] as Array<[string, number, RGB]>) {
    const c = mkFrame(lbl, { layout: 'VERTICAL', gap: 6, crossAlign: 'CENTER' })
    c.appendChild(mkFrame('Bar', { width: 48, height: h, radius: 10, fills: [solid(col)] }))
    c.appendChild(mkText(lbl, 10, fonts.medium, p.inkMuted))
    sBars.appendChild(c)
  }
  scCard.appendChild(sBars)
  content.appendChild(scCard)

  // Pipeline Checklist
  const listCard = mkFrame('Card / Pipeline', {
    width: 350,
    layout: 'VERTICAL',
    gap: 10,
    padX: 18,
    padY: 16,
    radius: 20,
    fills: [solid(p.white)],
    stroke: p.border,
  })
  listCard.appendChild(mkText('Pipeline status', 13, fonts.semibold, p.ink))
  for (const [name, status, bg, fg] of [
    ['Idea Validation', 'Completed', p.mintBg, p.mintInk],
    ['Market Research', 'In progress', p.lavenderBg, p.lavenderInk],
    ['12-Section Plan', 'Upcoming', p.amberBg, p.amberInk],
  ] as Array<[string, string, RGB, RGB]>) {
    const r = mkFrame(name, { width: 314, layout: 'HORIZONTAL', align: 'SPACE_BETWEEN', crossAlign: 'CENTER', padY: 4 })
    r.appendChild(mkText(name, 12, fonts.medium, p.ink))
    r.appendChild(mkPill(status, bg, fg, fonts.semibold, { size: 10, padX: 10, padY: 4 }))
    listCard.appendChild(r)
  }
  content.appendChild(listCard)

  screen.appendChild(content)

  // Floating Dark Pill Bottom Navigation (Payline + Eduplex fusion)
  const bottomNav = mkFrame('Bottom Nav Pill', {
    width: 350,
    height: 62,
    fills: [solid(p.dark)],
    radius: 999,
    layout: 'HORIZONTAL',
    align: 'SPACE_BETWEEN',
    crossAlign: 'CENTER',
    padX: 14,
  })
  for (const [icon, active] of [
    ['grid', true],
    ['folder', false],
    ['spark', false],
    ['chart', false],
    ['doc', false],
  ] as Array<[string, boolean]>) {
    const btn = mkFrame(`Tab / ${icon}`, {
      width: 44,
      height: 44,
      radius: 999,
      fills: active ? [solid(p.accent)] : [],
      layout: 'HORIZONTAL',
      align: 'CENTER',
      crossAlign: 'CENTER',
    })
    btn.appendChild(svgIcon(navIconSvg(icon, active ? rgbToHex(p.dark) : '#9AA1B5'), 19, icon))
    bottomNav.appendChild(btn)
  }
  screen.appendChild(bottomNav)

  return screen
}
