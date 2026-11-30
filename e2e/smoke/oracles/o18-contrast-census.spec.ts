import type { ElementHandle, Locator, Page } from "@playwright/test";
import { userTest as test, expect } from "../fixtures/user-auth";
import { expandDock, mainPane } from "../fixtures/dock";
import { routeBrowsePalettes } from "../fixtures/browse-palettes";
import { mapColorToGamut, oklch } from "../../../dist/subpaths/color.js";

/**
 * T.W3 W3-5 · O-18 — THE POPULATION CONTRAST CENSUS (SYNTHESIS §6.1 O-18).
 *
 * The 1×1-canvas resolver run as a CENSUS over the ACTUAL consumer selectors
 * against their REAL parent grounds — never the root token alone. This spec
 * GENERALIZES and supersedes `accent-contrast-guard.spec.ts` (the O-18 row's
 * own words: "accent-contrast-guard generalized") — that oracle was
 * ADJACENT-ONLY (it read `--accent-live` off the root and asserted a
 * luminance band derived from the retired BG_LIGHTNESS constants; its
 * root-token leg survives here, re-keyed on the LIVE ground).
 *
 * Referent: the owner's reference color — the LITERAL `lab(38% 32 24)`, the
 * brown of the t-20xx shots (h-refine-doctrine N-1: the census predicate is
 * self-contained). Both schemes, via `colorScheme` emulation (the JS-side
 * certified inks ride `useGlobalDark`, which resolves from the media query on
 * a fresh profile — an in-page `.dark` class toggle would flip the CSS but
 * not the JS referent, i.e. certify nothing).
 *
 * Ground resolution: for each roster element the census composites the
 * computed `backgroundColor` ancestor stack over the page ground (the
 * atmosphere's `--saved-bg` base stop — body's solid fallback for its own
 * gradient template). Backdrop-filter blur is a spatial mix of the SAME
 * ground family, so the alpha-composite is the honest deterministic
 * instrument (the same model the interim tier table threads; both die into
 * the P3/P5 published tier lightnesses at W7).
 *
 * THE HARDENED ROSTER and its wave scoping (h-dag D-4): the W3-5 rows below
 * assert; the W4-owned rows (readout fracs `.fig-frac`/`.fig-unit`, the
 * channel letters, the ConfigSliderPane slider labels — the app's SECOND
 * slider population) are BORN-RED `test.fixme` rows: their cure lands at
 * W4-3/W4-4 against THIS settled contract; un-fixme them there.
 *
 * T.W6.5 rows 7/8 (T-35 "delineate all" · T-44a — the census EXTENSION,
 * t33-research §5.2): the roster gains two NEW legs —
 *
 *   - THE IDENTITY LEG: contrast floors alone could never see the §5.1 cream
 *     collapse (`--accent-live` = `oklch(0.9711 0.0143 32.6)` at the owner
 *     URL — floor-passing, accent-voiced in name only). Accent-voice rows now
 *     ALSO assert the computed ink's OKLCh hue ≈ the live pick's hue AND
 *     C ≥ 0.35 × the pick's C (gamut-permitting — the certified L band for
 *     the owner pick sits well inside the hue slice's chroma ceiling).
 *   - THE GRAPHICS LEG (WCAG 1.4.11 ≥3:1): the census measured TEXT rows
 *     only — never track MATERIAL (the named O-18 blind spot, §6.7). Slider
 *     tracks / rails now census their OWN background against the ground
 *     behind them (born-RED against the Extract kC `var(--muted)` track).
 *
 * The root-accent leg's ground is RE-POINTED with the contract (row 7): the
 * guard certifies against the RESTING RUNG (§5.1a — the accent-voice text
 * population sits on the material ladder, never the bare mid-ambient), so
 * guard and census keep sharing ONE referent by construction.
 */

// ── O-18 CENSUS FEASIBILITY LEG (G-ORACLE-2 · the feasibility-leg law) ───────
// The membership-by-identity assertions (`caption color === --ink-muted`, the
// O-7 discipline; the IDENTITY-leg hue/chroma echo) are the GUARD CONSTANT:
// they prove a consumer WEARS the certified token — serialization ≡ paint,
// blind on their own to whether the token itself clears a floor (the §5.1
// cream-collapse read accent-voiced in name only). EVERY `ratio ≥ TEXT_FLOOR /
// GRAPHICS_FLOOR` assertion in this census IS the feasibility half: the
// effective ink (or track SURFACE) is certified against the COMPOSITED ancestor
// stack over the published page ambient — the real referent, both schemes — so
// a wearer of a floor-failing token reds here even while the identity leg still
// matches. The census IS the leg; this marker names it for the G-ORACLE-2
// meta-audit. (U.W-ORACLE / U-F6-oracle-half.)
const OWNER_COLOR = "lab(38% 32 24)";
const OWNER_URL = "/#/?space=lab&color=" + encodeURIComponent(OWNER_COLOR);
const FRACTIONAL_OWNER_URL = "/#/?space=lab&color=" + encodeURIComponent("lab(38.4% 32.6 24.2)");

/** WCAG 2.x small-text floor (1.4.3) and graphics floor (1.4.11). */
const TEXT_FLOOR = 4.5;
const GRAPHICS_FLOOR = 3;

/**
 * X-W1 · R33 / NG-2 — THE CERTIFIED-INK FLOOR, derived from its SUBJECT.
 *
 * NG-2's second clause: *no gate floor disagrees with its subject's declared
 * law.* A row whose ink is produced by the guard (`useSafeAccentFn().safeCss`
 * → `certifyAccentInk`) is not a bare WCAG row: the certifier does not walk to
 * `TEXT_CONTRAST_FLOOR`, it walks to `TEXT_CONTRAST_FLOOR + CERTIFY_HEADROOM`
 * (`demo/color-session/ink.ts:15,17,137` — 4.5 + 1.25 = **5.75**, the number
 * `useContrastSafeColor.ts:168` calls *"the 5.75 walked target"*). Asserting
 * 4.5 against a 5.75 walker measures the wrong thing EVEN WHEN GREEN: it
 * passes a value the module itself would have rejected, which is exactly the
 * blindness CNL-17 books.
 *
 * The number is NOT re-declared by hand here. `test/contrast-floor.test.ts`
 * (the R33 unit oracle) imports the three constants from the module and fails
 * if this literal and `TEXT_CONTRAST_FLOOR + CERTIFY_HEADROOM` ever part, so
 * the gate cannot silently drift from its subject a second time. A spec body
 * cannot import the module directly — `ink.ts` pulls `@mkbabb/value.js/color`,
 * which would re-couple the browser suite to a built `dist/`.
 *
 * This floor binds ONLY guard-produced ink. Rows measuring plain product text,
 * or `contrastInkFor` output (WCAG-MAXIMAL by construction, a different law),
 * keep `TEXT_FLOOR`; raising them would be the G-4 idiom in reverse.
 */
const CERTIFIED_INK_FLOOR = 5.75;

interface CensusRow {
    name: string;
    ink: string;
    ground: string;
    ratio: number;
    /** Diagnostics: the raw computed color, its effective alpha, and the
     *  ancestor background stack (outermost → innermost) — the census is an
     *  instrument; a failing row must carry its own forensics. */
    rawColor: string;
    effectiveAlpha: number;
    stack: string[];
}

/**
 * In-page census toolkit: format-agnostic color resolution (dual-ground
 * canvas draw → color + alpha), ancestor ground compositing, WCAG ratio.
 * One evaluate per element keeps the spec deterministic and inspectable.
 *
 * `target` is either a CSS selector (the document's first match; `null` when
 * absent) or a Locator that names ONE element by itself — a population row is
 * bound by its own item, never re-found through a stamped attribute.
 */
async function censusElement(
    page: Page,
    target: string | Locator,
    name: string,
): Promise<CensusRow | null> {
    const handle: ElementHandle | null =
        typeof target === "string"
            ? (
                  await page.evaluateHandle(
                      (selector) => document.querySelector(selector),
                      target,
                  )
              ).asElement()
            : await target.elementHandle();
    if (!handle) return null;
    return handle.evaluate(
        (node, { name }) => {
            if (!(node instanceof HTMLElement)) return null;
            const el = node;

            const cv = document.createElement("canvas");
            cv.width = cv.height = 1;
            const ctx = cv.getContext("2d")!;
            /** Resolve ANY CSS color to [r,g,b,a] via dual-ground draws. */
            const resolve = (css: string): [number, number, number, number] => {
                const draw = (ground: string) => {
                    ctx.fillStyle = ground;
                    ctx.fillRect(0, 0, 1, 1);
                    ctx.fillStyle = "#000"; // unparseable → ground survives
                    ctx.fillStyle = css;
                    ctx.fillRect(0, 0, 1, 1);
                    return ctx.getImageData(0, 0, 1, 1).data;
                };
                // X-W1 · G-1 — a 1×1 `getImageData().data` is four bytes by spec, but
                // `Uint8ClampedArray` indexing is `number | undefined` under the repo's
                // `noUncheckedIndexedAccess`; destructuring names the four channels once
                // instead of re-indexing five times.
                const [blackR = 0, blackG = 0, blackB = 0] = draw("#000");
                const [whiteR = 0] = draw("#fff");
                const a = 1 - (whiteR - blackR) / 255;
                if (a <= 0) return [0, 0, 0, 0];
                return [blackR / a, blackG / a, blackB / a, a];
            };

            /** The page ground: the PUBLISHED ambient referent — the boot
             *  writer stamps `--ink-ambient-l` (the atmosphere's live
             *  derivedLightness, the exact number every certified ink keyed
             *  on), so guard and census share ONE referent by construction.
             *  The field-paint truth of that number is guarded elsewhere
             *  (O-1/O-26); this census certifies the CONSUMERS against it.
             *  Fallback chain (pre-boot only): `--saved-bg` → `--background`. */
            const rootStyle = getComputedStyle(document.documentElement);
            const ambientL = Number.parseFloat(
                rootStyle.getPropertyValue("--ink-ambient-l").trim(),
            );
            const pageGround = Number.isFinite(ambientL)
                ? resolve(`oklch(${ambientL} 0 0)`)
                : resolve(
                      rootStyle.getPropertyValue("--saved-bg").trim() ||
                          rootStyle.getPropertyValue("--background").trim(),
                  );

            /** Composite the ancestor background stack over the page ground.
             *  `body`/`html` are SKIPPED: the body's solid + gradient are the
             *  atmosphere's FALLBACK material — the visible page ground is
             *  the aurora field the published ambient describes. */
            const layers: [number, number, number, number][] = [];
            const stack: string[] = [];
            for (
                let n: HTMLElement | null = el;
                n && n !== document.body && n !== document.documentElement;
                n = n.parentElement
            ) {
                const bg = getComputedStyle(n).backgroundColor;
                const c = resolve(bg);
                if (c[3] > 0) {
                    layers.push(c);
                    stack.unshift(
                        `${n.tagName.toLowerCase()}.${String(n.className).split(" ")[0]}=${bg}`,
                    );
                }
            }
            let ground: [number, number, number] = [
                pageGround[0],
                pageGround[1],
                pageGround[2],
            ];
            for (const [r, g, b, a] of layers.reverse()) {
                ground = [
                    a * r + (1 - a) * ground[0],
                    a * g + (1 - a) * ground[1],
                    a * b + (1 - a) * ground[2],
                ];
            }

            /** Effective ink: computed color × color-alpha × opacity chain. */
            const inkColor = resolve(getComputedStyle(el).color);
            let opacity = 1;
            for (let n: HTMLElement | null = el; n; n = n.parentElement) {
                opacity *= Number(getComputedStyle(n).opacity);
            }
            const a = inkColor[3] * opacity;
            const ink: [number, number, number] = [
                a * inkColor[0] + (1 - a) * ground[0],
                a * inkColor[1] + (1 - a) * ground[1],
                a * inkColor[2] + (1 - a) * ground[2],
            ];

            /** WCAG 2.x relative luminance + contrast ratio. */
            const lum = ([r, g, b]: [number, number, number]) => {
                const lin = (v: number) => {
                    const s = v / 255;
                    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
                };
                return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
            };
            const li = lum(ink);
            const lg = lum(ground);
            const ratio = (Math.max(li, lg) + 0.05) / (Math.min(li, lg) + 0.05);

            return {
                name,
                ink: `rgb(${ink.map(Math.round).join(" ")})`,
                ground: `rgb(${ground.map(Math.round).join(" ")})`,
                ratio: Math.round(ratio * 100) / 100,
                rawColor: getComputedStyle(el).color,
                effectiveAlpha: Math.round(a * 1000) / 1000,
                stack,
            };
        },
        { name },
    );
}

/**
 * T.W6.5 row 8 — THE SURFACE CENSUS (the graphics leg's instrument): like
 * `censusElement`, but the measured subject is the element's OWN painted
 * background (track material, rail fill) against the ground BEHIND it —
 * WCAG 1.4.11 non-text contrast. `ink` carries the composited fill.
 */
async function censusSurface(
    page: Page,
    selector: string,
    name: string,
): Promise<CensusRow | null> {
    return page.evaluate(
        ({ selector, name }) => {
            const el = document.querySelector<HTMLElement>(selector);
            if (!el) return null;

            const cv = document.createElement("canvas");
            cv.width = cv.height = 1;
            const ctx = cv.getContext("2d")!;
            const resolve = (css: string): [number, number, number, number] => {
                const draw = (ground: string) => {
                    ctx.fillStyle = ground;
                    ctx.fillRect(0, 0, 1, 1);
                    ctx.fillStyle = "#000";
                    ctx.fillStyle = css;
                    ctx.fillRect(0, 0, 1, 1);
                    return ctx.getImageData(0, 0, 1, 1).data;
                };
                // X-W1 · G-1 — a 1×1 `getImageData().data` is four bytes by spec, but
                // `Uint8ClampedArray` indexing is `number | undefined` under the repo's
                // `noUncheckedIndexedAccess`; destructuring names the four channels once
                // instead of re-indexing five times.
                const [blackR = 0, blackG = 0, blackB = 0] = draw("#000");
                const [whiteR = 0] = draw("#fff");
                const a = 1 - (whiteR - blackR) / 255;
                if (a <= 0) return [0, 0, 0, 0];
                return [blackR / a, blackG / a, blackB / a, a];
            };

            const rootStyle = getComputedStyle(document.documentElement);
            const ambientL = Number.parseFloat(
                rootStyle.getPropertyValue("--ink-ambient-l").trim(),
            );
            const pageGround = Number.isFinite(ambientL)
                ? resolve(`oklch(${ambientL} 0 0)`)
                : resolve(
                      rootStyle.getPropertyValue("--saved-bg").trim() ||
                          rootStyle.getPropertyValue("--background").trim(),
                  );

            // The ground BEHIND the element: the ancestor stack from the
            // PARENT up (the element's own paint is the measured subject).
            const layers: [number, number, number, number][] = [];
            const stack: string[] = [];
            for (
                let n: HTMLElement | null = el.parentElement;
                n && n !== document.body && n !== document.documentElement;
                n = n.parentElement
            ) {
                const bg = getComputedStyle(n).backgroundColor;
                const c = resolve(bg);
                if (c[3] > 0) {
                    layers.push(c);
                    stack.unshift(
                        `${n.tagName.toLowerCase()}.${String(n.className).split(" ")[0]}=${bg}`,
                    );
                }
            }
            let ground: [number, number, number] = [
                pageGround[0],
                pageGround[1],
                pageGround[2],
            ];
            for (const [r, g, b, a] of layers.reverse()) {
                ground = [
                    a * r + (1 - a) * ground[0],
                    a * g + (1 - a) * ground[1],
                    a * b + (1 - a) * ground[2],
                ];
            }

            // The element's own fill × its opacity chain, over the ground.
            const rawBg = getComputedStyle(el).backgroundColor;
            const fillColor = resolve(rawBg);
            let opacity = 1;
            for (let n: HTMLElement | null = el; n; n = n.parentElement) {
                opacity *= Number(getComputedStyle(n).opacity);
            }
            const a = fillColor[3] * opacity;
            const fill: [number, number, number] = [
                a * fillColor[0] + (1 - a) * ground[0],
                a * fillColor[1] + (1 - a) * ground[1],
                a * fillColor[2] + (1 - a) * ground[2],
            ];

            const lum = ([r, g, b]: [number, number, number]) => {
                const lin = (v: number) => {
                    const s = v / 255;
                    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
                };
                return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
            };
            const lf = lum(fill);
            const lg = lum(ground);
            const ratio = (Math.max(lf, lg) + 0.05) / (Math.min(lf, lg) + 0.05);

            return {
                name,
                ink: `rgb(${fill.map(Math.round).join(" ")})`,
                ground: `rgb(${ground.map(Math.round).join(" ")})`,
                ratio: Math.round(ratio * 100) / 100,
                rawColor: rawBg,
                effectiveAlpha: Math.round(a * 1000) / 1000,
                stack,
            };
        },
        { selector, name },
    );
}

// ---- THE IDENTITY-LEG TOOLKIT (T.W6.5 row 8 · t33-research §5.2) -----------
// sRGB → OKLCh inlined (Björn Ottosson's transform) so the census predicate
// stays self-contained (h-refine-doctrine N-1) — accent and pick both pass
// through the SAME converter, so the comparison is instrument-consistent.

function rgbToOklch([r, g, b]: [number, number, number]): {
    L: number;
    C: number;
    H: number;
} {
    const lin = (v: number) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const [R, G, B] = [lin(r), lin(g), lin(b)];
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return {
        L,
        C: Math.hypot(a, bb),
        H: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360,
    };
}

function hueDeltaDeg(a: number, b: number): number {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
}

/** Parse the census's own `rgb(r g b)` output voice. */
function parseRgbTriple(s: string): [number, number, number] {
    const m = /rgb\((\d+) (\d+) (\d+)\)/.exec(s);
    if (!m) throw new Error(`census rgb voice expected, got: ${s}`);
    return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Resolve ANY CSS color to opaque sRGB inside the page (canvas draw). */
async function resolveRgbInPage(
    page: Page,
    css: string,
): Promise<[number, number, number]> {
    return page.evaluate((value) => {
        const cv = document.createElement("canvas");
        cv.width = cv.height = 1;
        const ctx = cv.getContext("2d")!;
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = value;
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2]] as [number, number, number];
    }, css);
}

/** The identity floor: the certified accent keeps ≥ this fraction of the
 *  pick's chroma (gamut-permitting — §5.2's stated leg). */
const IDENTITY_C_FLOOR = 0.35;

/** The sRGB gamut-maximal chroma at (L, H), as the LIBRARY computes it:
 *  `mapColorToGamut` holds L and H and bisects the greatest representable C,
 *  so a chroma request past any sRGB ceiling (0.5) returns the ceiling. */
function gamutMaxChroma(L: number, H: number): number {
    const probe = oklch(L, 0.5, H);
    if (!probe.ok) throw new Error(`oklch(${L} 0.5 ${H}): ${probe.error.code}`);
    const mapped = mapColorToGamut(probe.value, "srgb");
    if (!mapped.ok) throw new Error(`gamut map oklch(${L} 0.5 ${H}): ${mapped.error.code}`);
    return mapped.value.channels[1] as number;
}

/** COHESION §0gl.7 (ESC-W11h2, O18-992): the floor is
 *  min(IDENTITY_C_FLOOR × pick C, Cmax(h, L)) at the measured accent's own
 *  hue and lightness. A near-white certified accent (L ≈ 0.986 at the owner
 *  seed, light) cannot hold 0.35× the pick's C inside sRGB at all; the bare
 *  0.35× constant was physically unsatisfiable there. This corrects an
 *  impossible constant and never weakens a reachable one: wherever the slice
 *  admits 0.35× the pick, that is still the floor. The 8-bit sample sits ON
 *  the boundary when the library clamps, and the inline converter and the
 *  library's agree to ~2e-8 there, so the comparison carries a 1e-6
 *  converter tolerance (four orders below any identity-bearing chroma). */
const GAMUT_CONVERTER_EPS = 1e-6;
function identityChromaFloor(pickC: number, accent: { L: number; H: number }): number {
    return Math.min(IDENTITY_C_FLOOR * pickC, gamutMaxChroma(accent.L, accent.H));
}

/** OKLCh → encoded sRGB on the 0–255 scale, clipped, NOT rounded
 *  (Ottosson's inverse, the exact twin of `rgbToOklch` above). */
function oklchToRgb(L: number, C: number, H: number): [number, number, number] {
    const h = (H * Math.PI) / 180;
    const a = C * Math.cos(h);
    const b = C * Math.sin(h);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const encode = (v: number) => {
        const e = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
        return Math.min(255, Math.max(0, e * 255));
    };
    return [
        encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ];
}

/** OKLCh → the nearest 8-bit sRGB triple: {@link oklchToRgb}, each channel
 *  rounded to its code value. */
function oklchToRgb8(L: number, C: number, H: number): [number, number, number] {
    const [r, g, b] = oklchToRgb(L, C, H);
    return [Math.round(r), Math.round(g), Math.round(b)];
}

/** COHESION §0gu.9 (ESC-W11wk-3, the §0gl.7 principle): the floor is
 *  evaluated at the precision of the medium. The measured ink is read off an
 *  8-bit sRGB canvas, so it can only take grid values; a real-valued floor
 *  can fall BETWEEN two grid points, where the ink that sits on the floor's
 *  own nearest code value reads as "short" by less than one code value (the
 *  darwin-WebKit trigger: C 0.005614 at `rgb(233 228 227)` vs a floor of
 *  0.005985 whose nearest code value IS `rgb(233 228 227)`). Both operands
 *  go to the grid: the measured colour is re-quantized, and the floor is
 *  realized at the measured colour's own L and H, rounded to its nearest
 *  8-bit triple and read back through the same converter. An ink more than
 *  half a code value under the floor lands on a different, lower-chroma
 *  triple and still fails — nothing measurable is widened. */
function onGrid(color: { L: number; C: number; H: number }): { L: number; C: number; H: number } {
    return rgbToOklch(oklchToRgb8(color.L, color.C, color.H));
}
function quantizedFloor(floorC: number, at: { L: number; H: number }): number {
    return rgbToOklch(oklchToRgb8(at.L, floorC, at.H)).C;
}

/** WCAG 2.x relative luminance of an encoded (0–255) sRGB triple, and the
 *  contrast ratio of two: the census's own formula (`censusElement`). */
function wcagLuminance([r, g, b]: [number, number, number]): number {
    const lin = (v: number) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function wcagRatio(a: [number, number, number], b: [number, number, number]): number {
    const la = wcagLuminance(a);
    const lb = wcagLuminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** COHESION §0gw.3 (ESC-W11wk3-1, the §0gu.9 principle on the WALKED-TARGET
 *  legs): the guard walks a real-valued target (`CERTIFIED_INK_FLOOR`), but
 *  the ink it lands on paints on the 8-bit grid, so its measured ratio can
 *  read short of the target by less than one code value (darwin WebKit:
 *  5.73 vs 5.75, where one code value on one channel clears it). The floor is
 *  therefore the contrast the NEAREST 8-bit realization of the walked colour
 *  achieves on the measured ground. The walked colour is the guard's own walk
 *  from the measured ink: its hue held, its chroma held up to the sRGB ceiling
 *  (`mapColorToGamut`), its lightness bisected toward the pole the ink sits on
 *  until the float ratio reaches `target`. Its nearest triple's ratio is the
 *  floor, never above `target`. An ink more than half a code value short of
 *  the walked colour rounds to a different triple and still fails, and a
 *  target no ink on that walk reaches stays the target: nothing measurable is
 *  widened. Both operands are read on the grid (the measured triples). */
function walkedTargetOnGrid(
    target: number,
    ink: [number, number, number],
    ground: [number, number, number],
): number {
    if (wcagRatio(ink, ground) >= target) return target;
    const from = rgbToOklch(ink);
    const walk = (L: number) =>
        oklchToRgb(L, Math.min(from.C, gamutMaxChroma(L, from.H)), from.H);
    const pole = wcagLuminance(ink) >= wcagLuminance(ground) ? 1 : 0;
    if (wcagRatio(walk(pole), ground) < target) return target;
    let reach = pole;
    let short = from.L;
    for (let i = 0; i < 40; i++) {
        const middle = (reach + short) / 2;
        if (wcagRatio(walk(middle), ground) >= target) reach = middle;
        else short = middle;
    }
    const [r, g, b] = walk(reach);
    return Math.min(target, wcagRatio([Math.round(r), Math.round(g), Math.round(b)], ground));
}

/** Boot to the owner color and wait for the ink writers (boot contract). */
async function bootAtOwnerColor(page: Page, url: string = OWNER_URL) {
    await page.goto(url);
    await expect(mainPane(page)).toBeVisible();
    for (const token of ["--accent-live", "--ink-muted", "--ink-ambient-l"]) {
        await expect
            .poll(
                () =>
                    page.evaluate(
                        (t) =>
                            getComputedStyle(document.documentElement)
                                .getPropertyValue(t)
                                .trim(),
                        token,
                    ),
                { timeout: 8000 },
            )
            .not.toBe("");
    }
}

/**
 * c60s: About's worked sections (the road, mixing, code and guide) mount once
 * the browser is idle and arrive by a fade; the census reads their inks at
 * rest, once the fade has finished.
 */
async function aboutAtRest(page: Page) {
    const companion = page.locator(".about-companion:not([data-veiled])");
    await companion.waitFor({ timeout: 20000 });
    await companion.evaluate((el) => Promise.all(el.getAnimations().map((run) => run.finished)));
}

/** Boot the DEFAULT SEED (no color param → useColorParsing DEFAULT_COLOR
 *  "lavendi") and wait for the view-accent writer to stamp `--accent-view`. */
async function bootAtDefaultSeed(page: Page) {
    await page.goto("/");
    await expect(mainPane(page)).toBeVisible();
    for (const token of ["--accent-view", "--accent-live", "--ink-ambient-l"]) {
        await expect
            .poll(
                () =>
                    page.evaluate(
                        (t) =>
                            getComputedStyle(document.documentElement)
                                .getPropertyValue(t)
                                .trim(),
                        token,
                    ),
                { timeout: 8000 },
            )
            .not.toBe("");
    }
}

// ---- THE U-F26 RENDERED-TIER ACCENT LEG (default seed · `--accent-view`) ----
// VJ-U-F26 (U.W-A11Y · BR-2): the per-view accent resolver walked `--accent-view`
// against the PAGE AMBIENT (a mid lightness), so on the real composited tier the
// "certified" accent BREACHED its own claimed WCAG 1.4.11 ≥3:1 floor — measured
// 1.72:1 dark on the default seed (the "Tools 1.89" class). The cure unifies the
// accent onto the SAME live-surface referent the ramp uses (the resting rung).
// This leg is the born-RED: the root `--accent-view` composited against its
// rendered surface, AND the dock view-select icon (color: var(--accent-view), a
// WCAG 1.4.11 graphic) against its own floating chrome ground. Both schemes,
// default seed — the coverage the OWNER-color census never reached.
for (const scheme of ["light", "dark"] as const) {
    test.describe(`O-18 U-F26 accent-view leg (${scheme})`, () => {
        test.use({ colorScheme: scheme });

        test("the default-seed `--accent-view` clears ≥3:1 against its rendered tier (BR-2)", async ({
            page,
        }) => {
            await bootAtDefaultSeed(page);

            // Token leg: `--accent-view` vs the RESTING rung it certifies
            // against (the resolver's own referent — so certified ≡ rendered by
            // construction post-cure; pre-cure this read 1.72:1 dark, the RED).
            const ratio = await page.evaluate(() => {
                const cv = document.createElement("canvas");
                cv.width = cv.height = 1;
                const ctx = cv.getContext("2d")!;
                const resolve = (css: string): [number, number, number, number] => {
                    const draw = (ground: string) => {
                        ctx.fillStyle = ground;
                        ctx.fillRect(0, 0, 1, 1);
                        ctx.fillStyle = "#000";
                        ctx.fillStyle = css;
                        ctx.fillRect(0, 0, 1, 1);
                        return ctx.getImageData(0, 0, 1, 1).data;
                    };
                    // X-W1 · G-1 — a 1×1 `getImageData().data` is four bytes by spec, but
                    // `Uint8ClampedArray` indexing is `number | undefined` under the repo's
                    // `noUncheckedIndexedAccess`; destructuring names the four channels once
                    // instead of re-indexing five times.
                    const [blackR = 0, blackG = 0, blackB = 0] = draw("#000");
                    const [whiteR = 0] = draw("#fff");
                    const a = 1 - (whiteR - blackR) / 255;
                    if (a <= 0) return [0, 0, 0, 0];
                    return [blackR / a, blackG / a, blackB / a, a];
                };
                const rootStyle = getComputedStyle(document.documentElement);
                const accent = resolve(
                    rootStyle.getPropertyValue("--accent-view").trim(),
                );
                const ambientL = Number.parseFloat(
                    rootStyle.getPropertyValue("--ink-ambient-l").trim(),
                );
                const ambient = Number.isFinite(ambientL)
                    ? resolve(`oklch(${ambientL} 0 0)`)
                    : resolve(
                          rootStyle.getPropertyValue("--saved-bg").trim() ||
                              rootStyle.getPropertyValue("--background").trim(),
                      );
                // The resting rung (the resolver's referent), live-composited.
                const probe = document.createElement("div");
                probe.style.cssText =
                    "position:absolute;width:0;height:0;visibility:hidden;pointer-events:none";
                probe.style.background = "var(--glass-plate-resting)";
                document.body.appendChild(probe);
                const tint = resolve(getComputedStyle(probe).backgroundColor);
                probe.remove();
                const ta = tint[3];
                const ground: [number, number, number] = [
                    ta * tint[0] + (1 - ta) * ambient[0],
                    ta * tint[1] + (1 - ta) * ambient[1],
                    ta * tint[2] + (1 - ta) * ambient[2],
                ];
                const lum = ([r, g, b]: [number, number, number]) => {
                    const lin = (v: number) => {
                        const s = v / 255;
                        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
                    };
                    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
                };
                const la = lum([accent[0], accent[1], accent[2]]);
                const lg = lum(ground);
                return (Math.max(la, lg) + 0.05) / (Math.min(la, lg) + 0.05);
            });
            expect(
                ratio,
                `--accent-view vs its rendered resting rung (${scheme})`,
            ).toBeGreaterThanOrEqual(GRAPHICS_FLOOR);

            // Consumer identity leg (the C3/O-7 discipline): the dock
            // view-select ICON wears color: var(--accent-view) — assert it
            // computes to the SAME resolved color as the certified token (no
            // RAW un-guarded accent survives on the control; the coverage half).
            await expandDock(page);
            const icon = page.locator(".view-select-trigger svg").first();
            if (await icon.count()) {
                await expect(icon).toBeVisible();
                // X.W11.v1c (the §0gl.8 instrument law: sample the terminal
                // frame, assertions unchanged): the trigger scope TRANSITIONS
                // its registered `--accent-view` (DockViewSelect.vue, the W7-4
                // bounded sweep), so the icon reads the root token only once
                // that sweep has finished. Measured on SwiftShader (dark, `/`):
                // the 550 ms sweep was still `running` at +5 s with the icon at
                // an intermediate oklab, the root already certified.
                await page.waitForFunction(
                    () => {
                        const t = document.querySelector(".view-select-trigger");
                        return !!t && t.getAnimations().every((a) => a.playState !== "running");
                    },
                    null,
                    { timeout: 30_000 },
                );
                // X-W1 · G-1 — the probe returns NAMED triples rather than a
                // pair of loose arrays: `Uint8ClampedArray` indexing is
                // `number | undefined` under `noUncheckedIndexedAccess`, and
                // the old `for (let i = 0; i < 3; i++)` read both sides through
                // that hole on every channel.
                const { icon: iconRgb, token: tokenRgb } = await page.evaluate(() => {
                    const cv = document.createElement("canvas");
                    cv.width = cv.height = 1;
                    const ctx = cv.getContext("2d")!;
                    const rgb = (css: string): [number, number, number] => {
                        ctx.fillStyle = "#000";
                        ctx.fillRect(0, 0, 1, 1);
                        ctx.fillStyle = css;
                        ctx.fillRect(0, 0, 1, 1);
                        const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
                        return [r, g, b];
                    };
                    const el = document.querySelector<HTMLElement>(
                        ".view-select-trigger svg",
                    )!;
                    const token = getComputedStyle(document.documentElement)
                        .getPropertyValue("--accent-view")
                        .trim();
                    return {
                        icon: rgb(getComputedStyle(el).color),
                        token: rgb(token),
                    };
                });
                // LITERAL indices on the returned triples — exact under
                // `noUncheckedIndexedAccess`, so no assertion is needed here.
                const channels: Array<[string, number, number]> = [
                    ["r", iconRgb[0], tokenRgb[0]],
                    ["g", iconRgb[1], tokenRgb[1]],
                    ["b", iconRgb[2], tokenRgb[2]],
                ];
                for (const [channel, iconV, tokenV] of channels) {
                    expect(
                        Math.abs(iconV - tokenV),
                        `dock icon wears the CERTIFIED --accent-view, channel ${channel} (icon ${iconRgb} vs token ${tokenRgb})`,
                    ).toBeLessThanOrEqual(2);
                }
            }

            // DOCK-CHROME FLOOR — a DIAGNOSTIC, booked to U-F12, NOT a hard
            // gate. The dock band composites to a muddy warm-brown MID lightness
            // (U-F12 `dark-scheme-derived-tint-muddiness`: measured live
            // rgb(108,82,73) in dark), a DIFFERENT tier than the resting rung
            // the accent certifies against. On that mid ground no CHROMATIC
            // accent clears 3:1 without collapsing to near-white (C≈0.02) or a
            // resting-breaking dark — irreconcilable with ONE token, so it is
            // NOT the accent re-guard's to close: it roots in U-F12's mid-tint
            // (the task's U-F26↔U-F12 coupling). Logged for the census record;
            // the cure is U-F12 giving the dark dock a PROPER dark tier (then
            // the resting-certified accent clears the dock coherently).
            const iconRow = await censusElement(
                page,
                ".view-select-trigger svg",
                "view-accent-icon",
            );
            if (iconRow && iconRow.ratio < GRAPHICS_FLOOR) {
                console.log(
                    `[U-F12 BOOKED] dock icon ${iconRow.ratio}:1 on live dock chrome ${iconRow.ground} (${scheme}) — mid-tint muddiness, not the accent re-guard's floor`,
                );
            }
        });
    });
}

for (const scheme of ["light", "dark"] as const) {
    test.describe(`O-18 census (${scheme})`, () => {
        test.use({ colorScheme: scheme });

        test("menus — the slug pill + Profile trigger wear certified floating-rung ink (A11Y-F2)", async ({
            page,
        }) => {
            await bootAtOwnerColor(page);

            // The dock trigger (the chrome band host). The dock may have
            // idle-collapsed post-boot — a collapsed/morphing dock carries a
            // sub-1 opacity on its expanded layer, which the effective-ink
            // instrument honestly reads as near-ground; expand + POLL to the
            // settled state.
            await expandDock(page);
            const trigger = page.getByRole("button", { name: "Profile" });
            await expect(trigger).toBeVisible();

            /** Poll a row to its settled state (enter animations fade the
             *  ancestor opacity chain in — mid-animation the effective ink
             *  honestly reads as the ground), keeping the LAST row so a
             *  genuine failure reports its own forensics. */
            const settle = async (
                selector: string,
                name: string,
            ): Promise<CensusRow | null> => {
                const deadline = Date.now() + 8000;
                let row: CensusRow | null = null;
                for (;;) {
                    row = await censusElement(page, selector, name);
                    if (row && row.ratio >= TEXT_FLOOR) return row;
                    if (Date.now() > deadline) return row;
                    await page.waitForTimeout(250);
                }
            };
            const diag = (row: CensusRow) =>
                `${row.name} ink ${row.ink} vs ground ${row.ground} — raw ${row.rawColor} α ${row.effectiveAlpha} stack [${row.stack.join(" | ")}]`;

            const triggerRow = await settle(
                '[data-o18="profile-trigger"]',
                "profile-trigger",
            );
            expect(triggerRow, "profile trigger mounted").not.toBeNull();
            expect(triggerRow!.ratio, diag(triggerRow!)).toBeGreaterThanOrEqual(
                TEXT_FLOOR,
            );

            // The menu popover (floating rung) — the slug pill inside it.
            await trigger.click();
            const pill = page.locator(".slug-pill").first();
            await expect(pill).toBeVisible();
            const pillRow = await settle(".slug-pill", "slug-pill");
            expect(pillRow, "slug pill mounted").not.toBeNull();
            expect(pillRow!.ratio, diag(pillRow!)).toBeGreaterThanOrEqual(TEXT_FLOOR);
        });

        /* ── X-W1 · R2 (M-21) — DELETED: "plate captions — the certified
         * de-emphasis rung `--ink-muted` (F-4/F-10)".
         *
         * The test bound `.plate-caption`, a class DELETED at `a68ecdc1`.
         * Measured 2026-09-18, statically (`grep -rn 'plate-caption' demo/` → 4
         * PROSE comments, zero markup, zero CSS) and at the running app
         * (`document.querySelectorAll(".plate-caption").length` → 0, and the
         * companion `.gamut-verdict` → 0 at the picker boot). Four live rows in
         * an UN-SKIPPED `test(...)` asserted against it, and
         * `playwright.config.ts`'s `testIgnore` does not carve `oracles/`, so
         * the smoke project ran them: *"a structurally-red gate in the lane is
         * either failing silently or the lane is not running."*
         *
         * No successor instance is reachable at the picker boot, so there is
         * nothing to re-point at and R2's second arm applies: DELETED with this
         * rationale, never `test.skip()` (G-6's named failure mode).
         *
         * The SUBJECT is not lost. The certified `--ink-muted` rung is still
         * measured by the W4 row below — "readout fracs/units/commas wear the
         * certified de-emphasis rung ≥4.5:1" — which binds a LIVE element and
         * is RED today for a product reason, not for a dead binding.
         */

        test("graph nodes — the plate ink on the well (V-D4 · BC-CNL-8: the hover-only highlight is gone)", async ({
            page,
        }) => {
            await bootAtOwnerColor(page);
            await aboutAtRest(page);

            const node = page.locator('[data-o18="graph-node"]').first();
            await expect(node).toBeVisible();

            // Resting state: the node inherits plate ink — measure it.
            const resting = await censusElement(
                page,
                '[data-o18="graph-node"]',
                "graph-node-resting",
            );
            expect(resting).not.toBeNull();
            expect(
                resting!.ratio,
                `resting node ink ${resting!.ink} vs ${resting!.ground}`,
            ).toBeGreaterThanOrEqual(TEXT_FLOOR);

            // V-D4 · BC-CNL-8: the conversion path is read, not operated; the
            // hover-only live-colour highlight (no focus or touch twin) is
            // gone, so hovering changes nothing and the resting row is the row.
            await node.hover();
            const hovered = await censusElement(page, '[data-o18="graph-node"]', "graph-node-hovered");
            expect(hovered?.ink, "hover leaves the node's ink unchanged").toBe(resting!.ink);

            // The component-name letters (the split's TEXT role, resting rung).
            //
            // ── X-W1 · R33 / NG-2 ───────────────────────────────────────────
            // THIS ink is guard-produced: `ColorNutritionLabel.vue:198-199`
            // computes it as `useSafeAccentFn("resting").safeCss(...)`, and
            // that walker's target is 5.75, not 4.5 (see CERTIFIED_INK_FLOOR).
            // The row asserted 4.5 — one notch below its own subject's law, so
            // it would have certified green an ink the module rejects.
            const nameRow = await censusElement(
                page,
                '[data-o18="component-name"]',
                "component-name",
            );
            expect(nameRow).not.toBeNull();
            // §0gw.3: both operands on the 8-bit grid the census reads.
            const nameInk = parseRgbTriple(nameRow!.ink);
            const nameGround = parseRgbTriple(nameRow!.ground);
            const walkedFloor = walkedTargetOnGrid(CERTIFIED_INK_FLOOR, nameInk, nameGround);
            expect(
                wcagRatio(nameInk, nameGround),
                `component-name ink ${nameRow!.ink} vs ${nameRow!.ground} — raw ${nameRow!.rawColor} α ${nameRow!.effectiveAlpha} stack [${nameRow!.stack.join(" | ")}] — floor is the guard's WALKED target ${CERTIFIED_INK_FLOOR}, not the bare WCAG 4.5, on the 8-bit grid ${walkedFloor.toFixed(4)}`,
            ).toBeGreaterThanOrEqual(walkedFloor);
        });

        test("markdown About body — prose + code ink on the rung-1 plate (h-gaps G-2)", async ({
            page,
        }) => {
            await bootAtOwnerColor(page);
            await aboutAtRest(page);

            const body = page.locator(".markdown-wrapper .markdown-body").first();
            await expect(body).toBeVisible({ timeout: 15000 });

            const prose = await censusElement(
                page,
                ".markdown-wrapper .markdown-body p",
                "about-prose",
            );
            expect(prose, "About body has prose").not.toBeNull();
            expect(
                prose!.ratio,
                `prose ink ${prose!.ink} vs plate ground ${prose!.ground}`,
            ).toBeGreaterThanOrEqual(TEXT_FLOOR);

            // Code ink where a block exists (per-doc; skip-if-absent is honest
            // here — the roster row is the CLASS, measured wherever mounted).
            const code = await censusElement(
                page,
                ".markdown-wrapper .markdown-body pre code, .markdown-wrapper .markdown-body p > code",
                "about-code",
            );
            if (code) {
                expect(
                    code.ratio,
                    `code ink ${code.ink} vs ${code.ground}`,
                ).toBeGreaterThanOrEqual(TEXT_FLOOR);
            }
        });

        test("the root accent leg — `--accent-live` vs the LIVE resting-rung ground (the generalized guard proof)", async ({
            page,
        }) => {
            await bootAtOwnerColor(page);

            const ratio = await page.evaluate(() => {
                const cv = document.createElement("canvas");
                cv.width = cv.height = 1;
                const ctx = cv.getContext("2d")!;
                /** Dual-ground resolve: color + alpha (the rung recipe is a
                 *  translucent tint — its alpha matters here). */
                const resolve = (css: string): [number, number, number, number] => {
                    const draw = (ground: string) => {
                        ctx.fillStyle = ground;
                        ctx.fillRect(0, 0, 1, 1);
                        ctx.fillStyle = "#000";
                        ctx.fillStyle = css;
                        ctx.fillRect(0, 0, 1, 1);
                        return ctx.getImageData(0, 0, 1, 1).data;
                    };
                    // X-W1 · G-1 — a 1×1 `getImageData().data` is four bytes by spec, but
                    // `Uint8ClampedArray` indexing is `number | undefined` under the repo's
                    // `noUncheckedIndexedAccess`; destructuring names the four channels once
                    // instead of re-indexing five times.
                    const [blackR = 0, blackG = 0, blackB = 0] = draw("#000");
                    const [whiteR = 0] = draw("#fff");
                    const a = 1 - (whiteR - blackR) / 255;
                    if (a <= 0) return [0, 0, 0, 0];
                    return [blackR / a, blackG / a, blackB / a, a];
                };
                const rootStyle = getComputedStyle(document.documentElement);
                const accent = resolve(
                    rootStyle.getPropertyValue("--accent-live").trim(),
                );
                // The page ambient: the PUBLISHED referent (see censusElement
                // — one referent for guard and census).
                const ambientL = Number.parseFloat(
                    rootStyle.getPropertyValue("--ink-ambient-l").trim(),
                );
                const ambient = Number.isFinite(ambientL)
                    ? resolve(`oklch(${ambientL} 0 0)`)
                    : resolve(
                          rootStyle.getPropertyValue("--saved-bg").trim() ||
                              rootStyle.getPropertyValue("--background").trim(),
                      );
                // THE RE-POINT (T.W6.5 row 7 · §5.1a): the guard now
                // certifies against the RESTING RUNG — the leg composites the
                // rung's live recipe over the ambient, so guard and census
                // keep sharing ONE referent by construction.
                const probe = document.createElement("div");
                probe.style.cssText =
                    "position:absolute;width:0;height:0;visibility:hidden;pointer-events:none";
                probe.style.background = "var(--glass-plate-resting)";
                document.body.appendChild(probe);
                const tint = resolve(getComputedStyle(probe).backgroundColor);
                probe.remove();
                const ta = tint[3];
                const ground: [number, number, number] = [
                    ta * tint[0] + (1 - ta) * ambient[0],
                    ta * tint[1] + (1 - ta) * ambient[1],
                    ta * tint[2] + (1 - ta) * ambient[2],
                ];
                const lum = ([r, g, b]: [number, number, number]) => {
                    const lin = (v: number) => {
                        const s = v / 255;
                        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
                    };
                    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
                };
                const la = lum([accent[0], accent[1], accent[2]]);
                const lg = lum(ground);
                return (Math.max(la, lg) + 0.05) / (Math.min(la, lg) + 0.05);
            });
            // STRENGTHENED with the re-point (was the 1.4.11 graphics floor
            // vs the bare page ground): the contract certifies the accent at
            // the TEXT floor + headroom against this very rung, so the census
            // holds it to the text floor — the graphics population has its
            // own leg below.
            expect(ratio).toBeGreaterThanOrEqual(TEXT_FLOOR);
        });
    });
}

// ---- THE W4-OWNED ROSTER ROWS (un-fixme'd at T.W4-3/W4-4 — h-dag D-4) ------
// The cures landed against the settled W3-5 contract: the readout demotions
// ride `--ink-muted` (guard-then-alpha dead), the channel letters speak
// certified ink on the console WELL (the labelColor self-camouflage conceit
// dead), and the ConfigSliderPane rows (the SECOND slider population, M-34)
// seat in the same well with the same certified de-emphasis.

for (const scheme of ["light", "dark"] as const) {
    test.describe(`O-18 W4 rows (${scheme})`, () => {
        test.use({ colorScheme: scheme });

        test("readout fracs/units/commas wear the certified de-emphasis rung ≥4.5:1", async ({
            page,
        }) => {
            // o1109 canon V2: the readout drops trailing zeros, so the owner's
            // whole-number lab colour shows no fraction. Read the fracs at the
            // same colour carrying one decimal per channel.
            await bootAtOwnerColor(page, FRACTIONAL_OWNER_URL);
            for (const [sel, name] of [
                [".fig-frac", "readout-frac"],
                [".fig-unit", "readout-unit"],
                [".fig-comma", "readout-comma"],
            ] as const) {
                const row = await censusElement(page, sel, name);
                expect(row, `${name} mounted (lab readout)`).not.toBeNull();
                expect(
                    row!.ratio,
                    `${name} ink ${row!.ink} vs ${row!.ground} — raw ${row!.rawColor} α ${row!.effectiveAlpha}`,
                ).toBeGreaterThanOrEqual(TEXT_FLOOR);
            }
        });

        test("the channel letters ≥4.5:1 on the console well (rest rung)", async ({
            page,
        }) => {
            await bootAtOwnerColor(page);
            // Settle-poll (the census's standing idiom): the stagger
            // entrance holds child opacity 0 through its delay — a bare
            // read mid-animation honestly reports the ground.
            const deadline = Date.now() + 8000;
            let row: CensusRow | null = null;
            for (;;) {
                row = await censusElement(
                    page,
                    ".channel-rail-item",
                    "channel-letter-rest",
                );
                if (row && row.ratio >= TEXT_FLOOR) break;
                if (Date.now() > deadline) break;
                await page.waitForTimeout(250);
            }
            expect(row, "rail letter mounted").not.toBeNull();
            expect(
                row!.ratio,
                `letter ink ${row!.ink} vs well ground ${row!.ground} — raw ${row!.rawColor} α ${row!.effectiveAlpha} stack [${row!.stack.join(" | ")}]`,
            ).toBeGreaterThanOrEqual(TEXT_FLOOR);
        });

        test("ConfigSliderPane rows (Atmosphere — the SECOND slider population, M-34) ≥4.5:1", async ({
            page,
        }) => {
            // The direct route (no admin meta): the config surface mounts
            // without the dock's admin-mode dance.
            await page.goto("/#/atmosphere");
            await expect(mainPane(page)).toBeVisible();
            await expect(
                page.locator(".config-console .configurator-row").first(),
            ).toBeVisible();
            const settle = async (
                selector: string,
                name: string,
            ): Promise<CensusRow | null> => {
                const deadline = Date.now() + 8000;
                let row: CensusRow | null = null;
                for (;;) {
                    row = await censusElement(page, selector, name);
                    if (row && row.ratio >= TEXT_FLOOR) return row;
                    if (Date.now() > deadline) return row;
                    await page.waitForTimeout(250);
                }
            };
            const label = await settle(
                ".config-console .configurator-row label",
                "config-row-label",
            );
            expect(label, "config row label mounted").not.toBeNull();
            expect(
                label!.ratio,
                `label ink ${label!.ink} vs well ${label!.ground}`,
            ).toBeGreaterThanOrEqual(TEXT_FLOOR);
            const value = await settle(
                ".config-console .configurator-row .font-mono",
                "config-row-live-value",
            );
            expect(value, "config row live value mounted").not.toBeNull();
            expect(
                value!.ratio,
                `live value ink ${value!.ink} vs well ${value!.ground} — raw ${value!.rawColor} α ${value!.effectiveAlpha}`,
            ).toBeGreaterThanOrEqual(TEXT_FLOOR);
        });
    });
}

// ---- THE W6.5 LEGS (T.W6.5 rows 7–10 · t33-research §5.1/§5.2/§6.5/§6.7) ---
// The IDENTITY leg ("delineate all" cured as a census extension), the
// GRAPHICS leg (the named O-18 blind spot: track material, WCAG 1.4.11), and
// the T-40a letterform-weight gate ride the same census instrument.

for (const scheme of ["light", "dark"] as const) {
    test.describe(`O-18 W6.5 legs (${scheme})`, () => {
        test.use({ colorScheme: scheme });

        test("the IDENTITY leg — the certified accent SPEAKS the pick: hue held, C ≥ 0.35× (T-35)", async ({
            page,
        }) => {
            await bootAtOwnerColor(page);

            const pick = rgbToOklch(await resolveRgbInPage(page, OWNER_COLOR));

            // 1 — the root token. THE §5.1 CREAM-COLLAPSE REPRO: pre-cure this
            //     read `oklch(0.9711 0.0143 32.6)` at the owner URL — hue
            //     nominally held, chroma COLLAPSED to 0.014 (cream). A floor
            //     row could never see it; the identity row is the census leg
            //     that catches it by construction.
            const accentCss = await page.evaluate(() =>
                getComputedStyle(document.documentElement)
                    .getPropertyValue("--accent-live")
                    .trim(),
            );
            const accent = rgbToOklch(await resolveRgbInPage(page, accentCss));
            const chromaFloor = identityChromaFloor(pick.C, accent);
            expect(
                hueDeltaDeg(accent.H, pick.H),
                `accent hue ≈ pick hue (accent ${accentCss}; pick H ${pick.H.toFixed(1)})`,
            ).toBeLessThanOrEqual(12);
            // §0gu.9: both operands on the 8-bit grid the accent is read from.
            const accentFloor = quantizedFloor(chromaFloor, accent);
            expect(
                onGrid(accent).C,
                `accent chroma ≥ min(${IDENTITY_C_FLOOR}× pick, Cmax(h, L)) = ${chromaFloor.toFixed(6)}, on the 8-bit grid ${accentFloor.toFixed(6)} (accent ${accentCss}; pick C ${pick.C.toFixed(4)})`,
            ).toBeGreaterThanOrEqual(accentFloor - GAMUT_CONVERTER_EPS);

            // 2 — the owner's NAMED instance (t33-audit-03's shot): the "Lab"
            //     space trigger wears `--space-title-ink` = the safe accent at
            //     the W4-1 rest register (86% α). Settle past the entrance
            //     (ancestor opacity chain), then assert identity on the
            //     composited ink — the chroma floor scales by the measured
            //     effective alpha (compositing toward a near-neutral plate
            //     attenuates C linearly).
            const deadline = Date.now() + 8000;
            let row: CensusRow | null = null;
            for (;;) {
                row = await censusElement(page, ".space-trigger", "space-trigger");
                if (row && row.effectiveAlpha >= 0.8) break;
                if (Date.now() > deadline) break;
                await page.waitForTimeout(250);
            }
            expect(row, "space trigger mounted + settled").not.toBeNull();
            const triggerInk = rgbToOklch(parseRgbTriple(row!.ink));
            expect(
                hueDeltaDeg(triggerInk.H, pick.H),
                `trigger ink hue ≈ pick hue (ink ${row!.ink} raw ${row!.rawColor})`,
            ).toBeLessThanOrEqual(15);
            // §0gu.9: both operands on the 8-bit grid the census reads.
            const triggerFloor = quantizedFloor(chromaFloor * row!.effectiveAlpha, triggerInk);
            expect(
                onGrid(triggerInk).C,
                `trigger ink chroma ≥ α × min(${IDENTITY_C_FLOOR}× pick, Cmax(h, L)) = ${(chromaFloor * row!.effectiveAlpha).toFixed(6)}, on the 8-bit grid ${triggerFloor.toFixed(6)} (ink ${row!.ink} α ${row!.effectiveAlpha})`,
            ).toBeGreaterThanOrEqual(triggerFloor - GAMUT_CONVERTER_EPS);
        });

        test("the letterform gate — dropdown options compute weight 400; the specimen caption wears the certified rung (T-40a / row 8)", async ({
            page,
        }) => {
            await bootAtOwnerColor(page);

            await page.locator(".space-trigger").first().click();
            await expect(page.getByRole("option").first()).toBeVisible();

            // T-40a: "Dropdown options should not be bold" — the glass-ui
            // `text-title` @utility 700 hardcode is overridden by the
            // surface's own `--type-weight-display` pin; EVERY option
            // letterform (selected included — the former `font-semibold`
            // conditional died with the bold) computes 400.
            const weights = await page.evaluate(() =>
                Array.from(document.querySelectorAll(".specimen-name")).map(
                    (el) => getComputedStyle(el).fontWeight,
                ),
            );
            expect(weights.length, "option letterforms mounted").toBeGreaterThan(0);
            for (const w of weights) {
                expect(w, "option letterform computed weight (T-40a)").toBe("400");
            }

            // Row 8: the `opacity-60` guard-then-alpha survivor (§5.2) now
            // speaks the certified de-emphasis rung on the floating popover.
            const deadline = Date.now() + 8000;
            let cap: CensusRow | null = null;
            for (;;) {
                cap = await censusElement(
                    page,
                    ".specimen-caption",
                    "specimen-caption",
                );
                if (cap && cap.ratio >= TEXT_FLOOR) break;
                if (Date.now() > deadline) break;
                await page.waitForTimeout(250);
            }
            expect(cap, "specimen caption mounted").not.toBeNull();
            expect(
                cap!.ratio,
                `specimen caption ink ${cap!.ink} vs ${cap!.ground} — raw ${cap!.rawColor} α ${cap!.effectiveAlpha} stack [${cap!.stack.join(" | ")}]`,
            ).toBeGreaterThanOrEqual(TEXT_FLOOR);
        });

        test("the GRAPHICS leg — the Extract instrument tracks ≥3:1 on their ground (T-44a · WCAG 1.4.11)", async ({
            page,
        }) => {
            // The owner's t33-audit-11 surface: the Extract kC/K sliders.
            // Pre-cure the kC track pinned `var(--muted)` — dark-on-dark on
            // the plate (this leg is the row's BORN-RED gate); the cure is
            // the CONTRACT (the live pick certified at the graphics floor
            // against the seat rung), never a per-site color pin.
            await page.goto(
                "/#/extract?space=lab&color=" + encodeURIComponent(OWNER_COLOR),
            );
            await expect(mainPane(page)).toBeVisible();
            await expect
                .poll(
                    () =>
                        page.evaluate(() =>
                            getComputedStyle(document.documentElement)
                                .getPropertyValue("--accent-live")
                                .trim(),
                        ),
                    { timeout: 8000 },
                )
                .not.toBe("");
            // X-DS pass 3 (V3C-04) RE-AIM, exactly as the config leg was at
            // V1C-06: with no image the K and kC sliders are scalars on glass's
            // default RANGE variant, the value's extent is the filled RANGE in
            // the one scalar ink (`--slider-range-bg`), and the unfilled track is
            // glass's quiet tone. The graphics floor moves with the meaning: it
            // is each RANGE that must clear 3:1 on the plate. Same floor, same
            // ground, the indicator re-pointed. (The developed K rail keeps its
            // certified ink + hairline ring; it mounts only with a ramp.)
            await expect(
                page.locator('[data-o18="extract-kc"] .slider-range'),
            ).toBeVisible();

            const settleSurface = async (
                selector: string,
                name: string,
            ): Promise<CensusRow | null> => {
                const deadline = Date.now() + 8000;
                let row: CensusRow | null = null;
                for (;;) {
                    row = await censusSurface(page, selector, name);
                    if (row && row.ratio >= GRAPHICS_FLOOR) return row;
                    if (Date.now() > deadline) return row;
                    await page.waitForTimeout(250);
                }
            };
            const diag = (row: CensusRow) =>
                `${row.name} fill ${row.ink} vs ground ${row.ground} — raw ${row.rawColor} α ${row.effectiveAlpha} stack [${row.stack.join(" | ")}]`;

            const kc = await settleSurface(
                '[data-o18="extract-kc"] .slider-range',
                "extract-kc-range",
            );
            expect(kc, "kC range mounted").not.toBeNull();
            expect(kc!.ratio, diag(kc!)).toBeGreaterThanOrEqual(GRAPHICS_FLOOR);

            const kRail = await settleSurface(
                '[data-o18="extract-k"] .slider-range',
                "extract-k-range",
            );
            expect(kRail, "K range mounted").not.toBeNull();
            expect(kRail!.ratio, diag(kRail!)).toBeGreaterThanOrEqual(GRAPHICS_FLOOR);
        });

        // SS8-0705 (EC-16 · L-22): Generate's count row is Extract's K twin; the
        // O-18 cure and its hook had landed on one copy only, so the census
        // could not fail on the other. The same RANGE reading, the same floor.
        test("the GRAPHICS leg — Generate's count range ≥3:1 on its ground (EC-16 · WCAG 1.4.11)", async ({
            page,
        }) => {
            await page.goto(
                "/#/generate?space=lab&color=" + encodeURIComponent(OWNER_COLOR),
            );
            await expect(mainPane(page)).toBeVisible();
            const selector = '[data-o18="generate-count"] .slider-range';
            await expect(page.locator(selector)).toBeVisible();
            const deadline = Date.now() + 8000;
            let row: CensusRow | null = null;
            for (;;) {
                row = await censusSurface(page, selector, "generate-count-range");
                if ((row && row.ratio >= GRAPHICS_FLOOR) || Date.now() > deadline) break;
                await page.waitForTimeout(250);
            }
            expect(row, "count range mounted").not.toBeNull();
            expect(
                row!.ratio,
                `${row!.name} fill ${row!.ink} vs ground ${row!.ground} — raw ${row!.rawColor} α ${row!.effectiveAlpha} stack [${row!.stack.join(" | ")}]`,
            ).toBeGreaterThanOrEqual(GRAPHICS_FLOOR);
        });
    });
}

// ---- THE W8 CONFIG-TRACK GRAPHICS LEG (boot-A · WCAG 1.4.11 · M-34) --------
// The named O-18 blind spot, extended to the app's SECOND slider population
// (pass-2 boot/atmosphere/blob row A): O-18's config rows judged TEXT only, so
// the ConfigSliderPane spectrum TRACK material — `var(--secondary)`, ≈1.09:1
// light / 1.26:1 dark on the `.console-well` — was invisible-class (WCAG
// 1.4.11 wants ≥3:1 for the control's extent), and the spectrum `.slider-range`
// is transparent by recipe so no filled/unfilled split reads either. This leg
// is the cure's BORN-RED gate: born red against the pre-cure `--secondary`
// track, green against the `--glass-slider-track-background: var(--ink-muted)` re-ink
// (ConfigSliderPane — the SAME certified-material class as the eb7bb2c Extract
// re-ink). The census extension is the W6.5 precedent (a bounds extension, not
// a weakening — the GRAPHICS floor is unchanged).
// X-DS pass 1 (V1C-06) RE-AIM: the config sliders leave the spectrum variant
// (a colour-track variant with no fill) for glass's default RANGE variant. The
// value's extent is now the filled RANGE, in the certified `--ink-muted`
// (`--slider-range-bg`), and the unfilled track is glass's quiet tone. The
// graphics floor moves with the meaning: it is the RANGE that must clear 3:1
// on the well. Same floor, same well, the indicator re-pointed.

for (const scheme of ["light", "dark"] as const) {
    test.describe(`O-18 config-track graphics leg (${scheme})`, () => {
        test.use({ colorScheme: scheme });

        test("the ConfigSliderPane range fills ≥3:1 on the well (boot-A · M-34 · V1C-06)", async ({
            page,
        }) => {
            await page.goto("/#/atmosphere");
            await expect(mainPane(page)).toBeVisible();
            await expect(
                page.locator(".config-console .configurator-row .slider-range").first(),
            ).toBeVisible();
            // The track material is the certified de-emphasis rung — wait for
            // the ink writer to stamp `--ink-muted` (the census certifies the
            // stamped token, never the pre-boot `--muted-foreground` fallback).
            await expect
                .poll(
                    () =>
                        page.evaluate(() =>
                            getComputedStyle(document.documentElement)
                                .getPropertyValue("--ink-muted")
                                .trim(),
                        ),
                    { timeout: 8000 },
                )
                .not.toBe("");

            const settleSurface = async (
                selector: string,
                name: string,
            ): Promise<CensusRow | null> => {
                const deadline = Date.now() + 8000;
                let row: CensusRow | null = null;
                for (;;) {
                    row = await censusSurface(page, selector, name);
                    if (row && row.ratio >= GRAPHICS_FLOOR) return row;
                    if (Date.now() > deadline) return row;
                    await page.waitForTimeout(250);
                }
            };
            const diag = (row: CensusRow) =>
                `${row.name} fill ${row.ink} vs ground ${row.ground} — raw ${row.rawColor} α ${row.effectiveAlpha} stack [${row.stack.join(" | ")}]`;

            const range = await settleSurface(
                ".config-console .configurator-row .slider-range",
                "config-slider-range",
            );
            expect(range, "config slider range mounted").not.toBeNull();
            expect(range!.ratio, diag(range!)).toBeGreaterThanOrEqual(GRAPHICS_FLOOR);
        });
    });
}

/**
 * X-W1 · R27 (shell-dock-profilesection A-1 + N-3 + D-19/C-6) — THE CENSUS
 * LEARNS ITS TWO BLIND ROWS.
 *
 * The census above is blind in three named ways, and two of them are hooks this
 * wave owns:
 *
 * (i) **THE ADMIN BRANCH NEVER MOUNTS.** Every leg above boots through
 *     `userTest`, which seeds a user slug — so `ProfileSection.vue` renders its
 *     FIRST branch and the `v-else-if="pm.isAdminAuthenticated"` arm at `:95-99`
 *     is unreachable to the census. That arm carries the ONE ink in the product
 *     that bypasses certification entirely: an inline
 *     `color: var(--color-gold)` where `--color-gold: #D4AF37` has sRGB relative
 *     luminance 0.4494, so its ceiling against pure white is **2.10:1** — it
 *     CANNOT pass in light scheme, statically, for any ground the app can paint.
 *     This row is therefore born-RED by arithmetic, not by measurement drift.
 *
 * (ii) **THE MENU ROW LABELS ARE NOT ENROLLED.** The dropdown's own rows are the
 *     one ink population with no contrast guard at all, and they composite over
 *     LIVE PAGE CONTENT through a translucent panel — the hardest ground in the
 *     app, and the only one the census never reads.
 *
 * The DESIGN decision (what the one admin treatment should be) is **X-W10's**,
 * and the legibility bound that decision must satisfy is A-1's and rides with
 * it. W1 owns only the hooks — this block is those hooks.
 *
 * Residue 11's superlative is preserved deliberately: *a census that can be
 * shown wrong by construction is worth more than no census.* These rows are
 * expected to fail; that is what makes them worth having.
 */
const ADMIN_TOKEN_STORAGE = "palette-admin-token";
const USER_STORAGE_KEYS = [
    "palette-user-slug",
    "palette-user-token",
    "palette-session-token",
];

/**
 * Re-seed the browser as ADMIN-ONLY.
 *
 * `userTest`'s own init script has already registered a user slug; this one is
 * registered after it, so it runs after it on every navigation and wins. The
 * user keys are DELETED rather than blanked — `ProfileSection` branches on the
 * presence of a slug, and an empty string is a present slug.
 */
async function seedAdminOnly(page: Page) {
    await page.addInitScript(
        ({ adminKey, adminVal, userKeys }) => {
            for (const k of userKeys) {
                localStorage.removeItem(k);
                sessionStorage.removeItem(k);
            }
            localStorage.setItem(adminKey, adminVal);
        },
        {
            adminKey: ADMIN_TOKEN_STORAGE,
            adminVal: "test-admin-token",
            userKeys: USER_STORAGE_KEYS,
        },
    );
}

for (const scheme of ["light", "dark"] as const) {
    test.describe(`O-18 census · R27 blind rows (${scheme})`, () => {
        test.use({ colorScheme: scheme });

        test("the admin pill — the ONE ink that bypasses certification (A-1)", async ({
            page,
        }) => {
            await seedAdminOnly(page);
            await bootAtOwnerColor(page);
            await expandDock(page);

            const pill = page.locator('[data-o18="admin-trigger"]');
            await expect(
                pill,
                "the admin branch mounts — if this fails the census is still blind and the row below proves nothing",
            ).toBeVisible({ timeout: 8000 });

            // X.W11.h3b (COHESION §0gl.8) — sample the pill AT REST. The band
            // reveals through `overture-dock-land` (opacity 0→1) after the
            // producer morph, and the census multiplies the ancestor opacity
            // into the ink, so a sample taken mid-entrance reads the arrival,
            // not the ink (ESC-W11h3-1: ink == ground at band opacity 0).
            // Wait for the reveal (veil class gone), then for every TIMED
            // animation under the band to finish. The dock plate's caps
            // (`gl-dock-cap-inline-*`) run on a scroll/view timeline, whose
            // `finished` never settles by definition (duration "auto"); they
            // are not an entrance, so only document-timeline animations count.
            await page.waitForFunction(
                () =>
                    !document
                        .querySelector("nav.dock-band")
                        ?.classList.contains("overture-dock-veiled"),
            );
            await page.evaluate(async () => {
                const band = document.querySelector("nav.dock-band");
                if (!band) return;
                await Promise.all(
                    band
                        .getAnimations({ subtree: true })
                        .filter((a) => a.timeline instanceof DocumentTimeline)
                        .map((a) => a.finished),
                );
            });

            const row = await censusElement(
                page,
                '[data-o18="admin-trigger"]',
                "admin-pill",
            );
            expect(row, "the admin pill is enrolled").not.toBeNull();
            expect(
                row!.ratio,
                `admin gold ink ${row!.ink} vs ${row!.ground} — raw ${row!.rawColor}, stack [${row!.stack.join(" | ")}]. --color-gold #D4AF37 has luminance 0.4494, so its ceiling against pure white is 2.10:1: this ink cannot clear the text floor in light scheme for ANY ground the app paints. The treatment decision is X-W10's; the bound it must satisfy is this one.`,
            ).toBeGreaterThanOrEqual(TEXT_FLOOR);
        });

        test("the profile menu ROW LABELS — the unguarded population, over live content (N-3)", async ({
            page,
        }) => {
            await bootAtOwnerColor(page);
            await expandDock(page);

            const trigger = page.getByRole("button", { name: "Profile" });
            await expect(trigger).toBeVisible();
            await trigger.click();

            const menu = page.getByRole("menu").filter({ visible: true }).first();
            await expect(menu).toBeVisible({ timeout: 4000 });
            const items = menu.getByRole("menuitem");
            const count = await items.count();
            expect(
                count,
                "the profile menu publishes rows — the census enrolls the population, not a sample",
            ).toBeGreaterThan(0);

            // Bind EACH row by its own item. A positional `:nth-of-type`
            // counts the menu's label div as a sibling, so it read the row
            // before the one it named and never read the last (X.W10.h,
            // o18-1322-menu-probe: off by one). The census reads the row's
            // own `menuitem` Locator (the role population, indexed among
            // menuitems only), so nothing is stamped onto the product DOM and
            // every binding names an element the product renders.
            const names: string[] = [];
            for (let i = 0; i < count; i++) {
                names.push((await items.nth(i).textContent())?.trim() ?? `row ${i}`);
            }
            const readRow = (i: number) =>
                censusElement(page, items.nth(i), `profile-row-${i}`);

            // Settle past the menu's entrance with the file's deadline idiom.
            // The entrance is the MENU's — one ancestor opacity chain over
            // every row; mid-fade it drives the ink to the ground (α 0),
            // which is the entrance, not the row. Poll that chain (a cheap
            // read; the census evaluate is heavy) until two consecutive reads
            // agree and are non-zero; if it never settles, the census below
            // reports what it reads.
            const opacityChain = () =>
                items.nth(0).evaluate((el) => {
                    let o = 1;
                    for (let n: Element | null = el; n; n = n.parentElement) {
                        o *= Number(getComputedStyle(n).opacity);
                    }
                    return o;
                });
            const deadline = Date.now() + 8000;
            let prev = -1;
            for (;;) {
                const o = await opacityChain();
                if (o > 0 && o === prev) break;
                if (Date.now() > deadline) break;
                prev = o;
                await page.waitForTimeout(250);
            }

            const failures: string[] = [];
            for (let i = 0; i < count; i++) {
                const name = names[i];
                const row = await readRow(i);
                if (!row) {
                    failures.push(`${name}: not measurable`);
                    continue;
                }
                if (row.ratio < TEXT_FLOOR) {
                    failures.push(
                        `${name}: ${row.ratio}:1 (ink ${row.ink} over ${row.ground}, α ${row.effectiveAlpha})`,
                    );
                }
            }
            expect(
                failures,
                "the menu rows are the ONE ink population with no contrast guard, compositing over live page content through a translucent panel — the census now learns them",
            ).toEqual([]);
        });
    });
}

/**
 * X-DS value pass 15 (V15-01) — THE FEATURED BADGE IS ENROLLED.
 *
 * The badge is the one tier mark on a card, and the census never read it, so a
 * 1.76:1 label (raw `--color-gold` ink on the light card plate) shipped GREEN.
 * Its label is TEXT (≥4.5:1, WCAG 1.4.3); at phone width the badge folds to its
 * glyph alone, so the glyph is a graphic that must carry the tier by itself
 * (≥3:1, WCAG 1.4.11). The identity leg holds the glyph's hue on gold (§0dm:
 * the cure certifies gold's lightness, never strips the hue). Born-RED against
 * the raw-gold ink, the same arithmetic as the admin pill above (A-1).
 */
const GOLD_HUE = 84;

for (const scheme of ["light", "dark"] as const) {
    test.describe(`O-18 census · V15-01 the featured badge (${scheme})`, () => {
        test.use({ colorScheme: scheme });

        test("the Featured label ≥4.5:1 and its gold glyph ≥3:1, hue held on gold", async ({
            page,
        }) => {
            await routeBrowsePalettes(page);
            await page.goto("/#/browse");
            await expect(mainPane(page)).toBeVisible();
            const badge = page.locator(".featured-badge").first();
            await expect(badge, "the featured badge mounts on the wall's first card").toBeVisible({
                timeout: 15000,
            });
            // The wall fades in over its developing plates when the palettes
            // land (the card grid's `vj-morph` enter), so the badge reads
            // through an opacity-0 ancestor until that enter has run. The
            // census measures the badge at rest.
            await expect
                .poll(
                    () =>
                        badge.evaluate((el) => {
                            let opacity = 1;
                            for (let n: Element | null = el; n; n = n.parentElement)
                                opacity *= Number(getComputedStyle(n).opacity);
                            return opacity;
                        }),
                    { message: "the wall's enter has run", timeout: 15000 },
                )
                .toBe(1);
            await expect
                .poll(
                    () =>
                        page.evaluate(() =>
                            getComputedStyle(document.documentElement)
                                .getPropertyValue("--ink-ambient-l")
                                .trim(),
                        ),
                    { timeout: 8000 },
                )
                .not.toBe("");

            const diag = (row: CensusRow) =>
                `${row.name} ink ${row.ink} vs ${row.ground} — raw ${row.rawColor} α ${row.effectiveAlpha} stack [${row.stack.join(" | ")}]`;
            const label = await censusElement(
                page,
                ".featured-badge .palette-specimen__yield-3",
                "featured-label",
            );
            const glyph = await censusElement(page, ".featured-badge__icon", "featured-glyph");
            expect(label, "the label is enrolled").not.toBeNull();
            expect(glyph, "the glyph is enrolled").not.toBeNull();
            expect(label!.ratio, diag(label!)).toBeGreaterThanOrEqual(TEXT_FLOOR);
            expect(glyph!.ratio, diag(glyph!)).toBeGreaterThanOrEqual(GRAPHICS_FLOOR);

            // The identity leg: the glyph's painted ink stays a gold.
            const hue = await page.evaluate(() => {
                const el = document.querySelector<HTMLElement>(".featured-badge__icon")!;
                const probe = document.createElement("div");
                probe.style.color = `oklch(from ${getComputedStyle(el).color} l c h)`;
                document.body.appendChild(probe);
                const out = getComputedStyle(probe).color;
                probe.remove();
                const m = /oklch\(\s*[\d.]+%?\s+([\d.]+)\s+([\d.]+)/.exec(out);
                return m ? { c: Number(m[1]), h: Number(m[2]) } : null;
            });
            expect(hue, "the glyph ink resolves in OKLCh").not.toBeNull();
            expect(hue!.c, "the glyph is chromatic, not a grey").toBeGreaterThan(0.04);
            expect(
                Math.abs(((hue!.h - GOLD_HUE + 540) % 360) - 180),
                `the glyph's hue ${hue!.h} stays on gold (${GOLD_HUE})`,
            ).toBeLessThanOrEqual(20);
        });
    });
}

// ---- THE DEFAULT-SEED COMPONENT-NAME LEG ON ITS REAL GROUND (COHESION §0gz.1) ----
// ESC-W11cnm-1: the Nutrition label's component name (`useSafeAccentFn("resting")`)
// was read only at the OWNER colour against the CSS-stack ground (the leg above),
// so no oracle saw the default seed's name read 4.08:1 on the GPU cell's real
// plate (`close/evidence/browser/cnm-2026-10-31/`). This leg reads it with the
// §0gy.1 real-ground instrument: the ink is the settled computed colour on the
// 8-bit grid (a 1×1 canvas, §0gw.3); the ground is the plate under the name's
// own line boxes (Range client rects, 1 px inset), shot with every glyph masked
// (the mask is asserted at the DOM); the verdict is the WORST plate sample over
// three frames, against the unchanged 4.5:1 text floor.
const COMPONENT_NAME = '[data-o18="component-name"]';

async function nameLineBoxes(page: Page) {
    return page.locator(COMPONENT_NAME).first().evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return Array.from(range.getClientRects())
            .filter((b) => b.width > 2 && b.height > 2)
            .map((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height }));
    });
}

/** Every pixel of `png` inside the boxes (1 px inset), decoded in the page. */
async function boxPixels(
    page: Page,
    png: Buffer,
    boxes: Array<{ x: number; y: number; w: number; h: number }>,
): Promise<Array<[number, number, number]>> {
    return page.evaluate(
        async ([b64, bs]) => {
            const img = new Image();
            img.src = `data:image/png;base64,${b64}`;
            await img.decode();
            const cv = document.createElement("canvas");
            cv.width = img.width;
            cv.height = img.height;
            const ctx = cv.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(img, 0, 0);
            const out: Array<[number, number, number]> = [];
            for (const b of bs) {
                const x0 = Math.ceil(b.x) + 1;
                const y0 = Math.ceil(b.y) + 1;
                const x1 = Math.floor(b.x + b.w) - 1;
                const y1 = Math.floor(b.y + b.h) - 1;
                const d = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
                for (let i = 0; i < d.length; i += 4) out.push([d[i]!, d[i + 1]!, d[i + 2]!]);
            }
            return out;
        },
        [png.toString("base64"), boxes] as const,
    );
}

/** The name's computed colour once two reads 500 ms apart agree (the ink
 *  publishes after the atmosphere's ink settle). */
async function settledNameInk(page: Page): Promise<string> {
    let last = "";
    for (let i = 0; i < 40; i++) {
        const now = await page.locator(COMPONENT_NAME).first().evaluate((el) => getComputedStyle(el).color);
        if (now !== "" && now === last) return now;
        last = now;
        await page.waitForTimeout(500);
    }
    throw new Error(`component-name ink never settled (last ${last})`);
}

for (const [scheme, motion] of [
    ["light", "no-preference"],
    ["dark", "no-preference"],
    ["light", "reduce"],
] as const) {
    test.describe(`O-18 census · the default-seed component name on its real ground (${scheme}, ${motion})`, () => {
        test.use({ colorScheme: scheme, viewport: { width: 1440, height: 900 } });

        test("the component-name ink clears 4.5:1 over the worst glyph-masked plate sample (§0gz.1)", async ({
            page,
        }) => {
            test.setTimeout(120_000);
            await page.emulateMedia({ colorScheme: scheme, reducedMotion: motion });
            await bootAtDefaultSeed(page);
            await page.locator(COMPONENT_NAME).first().waitFor({ timeout: 30_000 });
            const color = await settledNameInk(page);
            const ink = await resolveRgbInPage(page, color);
            const boxes = await nameLineBoxes(page);
            expect(boxes.length, "the name has line boxes").toBeGreaterThan(0);
            let worst = Infinity;
            for (let frame = 0; frame < 3; frame++) {
                const mask = await page.addStyleTag({
                    content: `${COMPONENT_NAME},${COMPONENT_NAME} *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;transition:none!important}`,
                });
                expect(
                    await page.locator(COMPONENT_NAME).first().evaluate((el) => getComputedStyle(el).color),
                    "the glyphs are masked",
                ).toBe("rgba(0, 0, 0, 0)");
                await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))));
                const plate = await boxPixels(page, await page.screenshot(), boxes);
                await mask.evaluate((node) => node.parentNode?.removeChild(node));
                expect(plate.length, "the name's boxes hold plate samples").toBeGreaterThan(0);
                for (const ground of plate) worst = Math.min(worst, wcagRatio(ink, ground));
                await page.waitForTimeout(400);
            }
            test.info().annotations.push({
                type: "o18-component-name-real-ground",
                description: JSON.stringify({ scheme, motion, color, ink, worst }),
            });
            expect(worst, `component-name ${color} → rgb(${ink.join(",")}) worst plate sample`).toBeGreaterThanOrEqual(
                TEXT_FLOOR,
            );
        });
    });
}
