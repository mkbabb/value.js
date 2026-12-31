import { computed, ref, watch, type ShallowRef } from "vue";
import {
    PICKER_CHANNELS,
    channelNumber,
    convertPickerColor,
    resolveMissingChannels,
    serializePickerColor,
    withAlpha,
    withChannel,
    withNormalizedChannel,
    type PickerColor,
    type PickerSpace,
} from "./picker-color";
import { clampColorToSpaceDomain } from "./valueDomain";
import type { ColorModel } from "./color-model";
import {
    createDefaultColorModel,
    colorToHexString,
    resolveColorSpace,
} from "./color-model";
import { useColorParsing } from "./useColorParsing";
import { useSliderGradients } from "./useSliderGradients";
import { useColorNameResolution } from "./useColorNameResolution";
import { useColorPersistence } from "./useColorPersistence";
import { useAtmosphereFrameCoalesce, useColourLive } from "./useAtmosphereFrameCoalesce";
import { useColourGlide } from "./useColourGlide";

/**
 * useColorPipeline — the ONE color-state spine (S.W2 · W2-1). Merges the former
 * App.vue→useAppColorModel + ColorPicker→useColorModel graph onto ONE composable
 * owning: ONE model (the App-owned ShallowRef, consumed directly — the picker's
 * second shallowRef copy + its defineModel round-trip are GONE, the picker
 * INJECTS this); ONE derivation set (cssColor / cssColorOpaque / the canonical
 * per-space savedColorStrings — seed rider 4, twins deleted); the stableHue
 * invariant preserved bit-for-bit; and declared persistence precedence
 * (URL-hash-wins-on-load, else the localStorage→model restore below, gated
 * behind URL-wins). The boot-material sink (`--saved-bg-*`/the
 * `color-picker-ground` record since T.W2-2) moved to useAtmosphere at W6-1
 * — it carries the DERIVED field material, which only the atmosphere owns.
 */
export function useColorPipeline(model: ShallowRef<ColorModel>) {
    // T-33a (T.W6.5-P) — the BORN value enters the domain law too: the model
    // arrives HYDRATED (boot/hydrate.ts seeds URL/storage/default before the
    // pipeline exists — W2-1's ordering law), so a deep-linked
    // `lab(40% 999 47)` would otherwise live in the model unclamped until
    // the first gated write. Clamp before the first derivation (initHsv
    // below reads it).
    if (model.value.color) {
        model.value = { ...model.value, color: clampColorToSpaceDomain(model.value.color) };
    }

    // The sentinel — NOT a copy — distinguishes a self-originated write (slider/
    // component edit, which carries hue explicitly) from an external one (URL
    // load, palette apply, reset, which must refresh the stable hue).
    let lastWrittenModel: ColorModel | null = null;

    const updateModel = (patch: Partial<ColorModel>) => {
        // T-33a (T.W6.5-P) — the ONE write gate: every color landing on the
        // model enters its space's value domain here (the dynamic-max law —
        // `./valueDomain`), so `lab(40% 999 47)` inks the space max and the
        // readout reservation's worst case is true by construction.
        const next = {
            ...model.value,
            ...patch,
            ...(patch.color ? { color: clampColorToSpaceDomain(patch.color) } : {}),
        };
        lastWrittenModel = next;
        model.value = next; // the ONE ref — synchronous; derivations recompute now
    };

    // Stable HSV hue: oklch→HSV loses hue at low chroma (atan2(0,0)=0). stableHue
    // is the hue source-of-truth; refreshed only on external color changes.
    const initHsv = convertPickerColor(model.value.color, "hsv");
    const stableHue = ref(channelNumber(initHsv, "h"));

    watch(
        () => model.value,
        (m) => {
            if (m === lastWrittenModel) return; // skip self-originated writes
            if (!m.color) return;
            // T-33a — the EXTERNAL-write seam: the App's URL live-sync writes
            // `model.value` directly BY DESIGN (`patchModelExternal` — an
            // updateModel write would be marked self-originated and skip this
            // very watch's stableHue refresh), so the domain law binds here
            // for that origin class; pre-flush, so render reads clamped truth.
            try {
                const hsv = convertPickerColor(m.color, "hsv");
                const s = channelNumber(hsv, "s");
                const v = channelNumber(hsv, "v");
                if (s * v > 0.01) stableHue.value = channelNumber(hsv, "h");
            } catch {
                /* ignore */
            }
        },
    );

    // --- Derived colors (ONE set) ---
    const currentPhysicalColor = computed(() => model.value.color);

    // SS8-0035 — the OUTWARD strings resolve a missing component (CSS Color 4
    // §4.2: `none` is zero once converted). Every consumer of these two
    // converts across spaces; a `rgb(none 50 50)` deep link threw
    // `color_missing_channel` out of the atmosphere and the About markdown.
    // The model, the echo and the persisted string keep `none` (gate N4).
    const outwardColor = computed(() => resolveMissingChannels(model.value.color));

    const cssColor = computed(() => serializePickerColor(outwardColor.value));

    const cssColorOpaque = computed(() => serializePickerColor(withAlpha(outwardColor.value, 1)));

    const HSVCurrentColor = computed(() => {
        const hsv = convertPickerColor(model.value.color, "hsv");
        return withChannel(hsv, "h", stableHue.value);
    });

    const currentColorOpaque = computed(() => withAlpha(model.value.color, 1));

    const currentColorSpace = computed(() =>
        resolveColorSpace(model.value.selectedColorSpace),
    );

    const colorComponents = computed(() => {
        if (model.value.selectedColorSpace === "hex") {
            return [["hex", 0]] as [string, any][];
        }
        return PICKER_CHANNELS[currentColorSpace.value].map((meta) => [meta.key, meta] as [string, unknown]);
    });
    // --- Delegated composables (identical wiring to the former useColorModel) ---
    const {
        parseColor,
        setCurrentColor,
        parseAndSetColor,
        parseAndSetColorDebounced,
        parseError,
        clearParseError,
        generateRandomColor,
        astEcho,
        gamutVerdict,
    } = useColorParsing({ model, updateModel, stableHue, currentColorSpace });

    // Persistence collaborator (S.W2 gate row 6): localStorage store + restore +
    // write-through, lifted to a sibling to hold the spine ≤ 400 LoC. The
    // pipeline stays the ONE spine; `restoreFromStorage` re-exports unchanged.
    const { restoreFromStorage, resetStorage } = useColorPersistence({
        model,
        updateModel,
        parseAndSetColor,
        parseColor,
    });

    const {
        componentsSlidersStyle,
        currentColorComponentsFormatted,
        currentColorRanges,
    } = useSliderGradients({
        model,
        currentColorOpaque,
        currentColorSpace,
        stableHue,
        currentPhysicalColor,
    });

    const {
        currentColorName,
        formattedCurrentColor,
        savedColorLabel,
        currentColorMeta,
        crownKey,
        canProposeName,
    } = useColorNameResolution({ model, currentPhysicalColor, currentColorSpace });
    // --- Saved colors (canonical: the picker's per-space formatted twin) ---
    // Through the list alone: a colour step keeps the list, so the strings (and
    // every row that shows them) stand until the list itself changes.
    const savedColors = computed(() => model.value.savedColors);
    const savedColorStrings = computed(() => savedColors.value.map(serializePickerColor));
    // --- Component / space mutation ---
    const updateToColorSpace = (to: PickerSpace) => {
        const color = convertPickerColor(model.value.color, to);
        setCurrentColor(color, model.value.selectedColorSpace);
    };

    const formatForSelectedDisplaySpace = (color: PickerColor) => {
        if (model.value.selectedColorSpace === "hex") {
            return colorToHexString(color);
        }
        return serializePickerColor(color);
    };

    const applyExternalColor = (cssColor: string) => {
        const parsed = parseColor(cssColor);
        const resolved = resolveColorSpace(model.value.selectedColorSpace);
        const converted = convertPickerColor(parsed, resolved);
        setCurrentColor(parsed, model.value.selectedColorSpace);
        updateModel({ inputColor: formatForSelectedDisplaySpace(converted) });
    };

    const updateColorComponent = (
        value: number,
        component: string,
        normalized: boolean = false,
    ) => {
        if (Number.isNaN(value) || !Number.isFinite(value)) return;
        const color = component === "alpha"
            ? withAlpha(model.value.color, normalized ? value : value / 100)
            : normalized
              ? withNormalizedChannel(model.value.color, component, value)
              : withChannel(model.value.color, component, value);
        updateModel({ color });

        if (component === "h" || component === "hue") {
            const hsv = convertPickerColor(color, "hsv");
            stableHue.value = channelNumber(hsv, "h");
        }
    };

    // --- Palette handlers ---

    function onPaletteAddColor(cssColor: string) {
        const savedColors = [...model.value.savedColors];
        const currentStr = serializePickerColor(model.value.color);
        const alreadyExists = savedColors.some(
            (c) => serializePickerColor(c) === currentStr,
        );
        if (alreadyExists) return;
        try {
            savedColors.push(parseColor(cssColor));
            updateModel({ savedColors });
        } catch {
            /* ignore */
        }
    }

    function onPaletteApply(colors: string[]) {
        const parsed = colors
            .map((css) => {
                try {
                    return parseColor(css);
                } catch {
                    return null;
                }
            })
            .filter((c): c is PickerColor => c !== null);
        updateModel({ savedColors: parsed });
    }
    // --- App-level entry points (folded from useAppColorModel) ---

    const resetToDefaults = () => {
        const fresh = createDefaultColorModel();
        model.value = fresh; // external-origin: stableHue watch refreshes from it
        resetStorage(fresh); // cancel pending write + seed the fresh projection
    };

    const applyColorString = (css: string) => {
        try {
            const parsed = parseColor(css);
            const resolved = resolveColorSpace(model.value.selectedColorSpace);
            const color = convertPickerColor(parsed, resolved);
            const inputColor = formatForSelectedDisplaySpace(color);
            updateModel({ color, inputColor });
        } catch {
            /* ignore parse errors */
        }
    };

    // W6-1 (S.W6): the former applyTokens sink is GONE from the pipeline. It
    // persisted the RAW opaque pick — the boot↔field material mismatch behind
    // the load darkening/lightening snap (the ground painted the pick, the
    // first aurora frame painted the derived field). The boot material is now
    // owned by useAtmosphere: the `--saved-bg-0..3` per-stop tokens + the
    // `color-picker-ground` record (T.W2-2) carry the derived GRADIENT, so
    // boot → first frame is ONE material. The inline-background clears died
    // with the index.html boot script's inline writes (the fouc-guard
    // gradient template is the one pre-hydration ground now). (--accent-live
    // and the W7-4 per-view accent tokens stay App-scoped — they read
    // contrast/view state, seed rider 1.)

    // --- W3-1 (S.W3): rAF-coalesce the colour → atmosphere fan-out ---
    // The coalesced projection the atmosphere fan-out consumes (aurora seed +
    // blob palette + `--accent-live`): AT MOST ONE derive per animation frame
    // under a slider drag, S-18 last-of-frame-wins preserved bit-for-bit. Lifted
    // to `useAtmosphereFrameCoalesce` at T.W6.5 close (the PP-8 cohesion cure) —
    // the perf concern + its rAF lifecycle + the full rationale travel whole into
    // the named composable; the picker's own instant surfaces keep synchronous
    // `cssColorOpaque`, only the atmosphere coalesces.
    const cssColorOpaqueFrame = useAtmosphereFrameCoalesce(cssColorOpaque);
    // o1105-r2 perf: true while a drag (any continuous input) drives the
    // colour. Its readers hold what only needs the settled colour and snap
    // what tracks the live one, so a drag never runs a colour transition.
    const inputLive = useColourLive(cssColorOpaqueFrame, undefined, cssColorOpaque);
    // The page's colour (the atmosphere fan-out's seed) glides to a discrete
    // change instead of cutting to it, and the glide runs down the drag's
    // live path, so `colourLive` is on for a drag and for a glide alike.
    const { colour: cssColorAtmosphere, gliding } = useColourGlide(cssColorOpaqueFrame, inputLive);
    const colourLive = computed(() => inputLive.value || gliding.value);

    return {
        // Model
        model,
        updateModel,
        // Derived colors (ONE set)
        currentPhysicalColor,
        cssColor,
        cssColorOpaque,
        // W3-1: the rAF-coalesced opaque colour the atmosphere fan-out consumes
        // (aurora seed + blob palette + --accent-live) — one derive per frame.
        cssColorOpaqueFrame,
        // The page's colour: the frame colour, glided across a discrete change.
        cssColorAtmosphere,
        colourLive,
        HSVCurrentColor,
        stableHue,
        currentColorOpaque,
        currentColorSpace,
        colorComponents,
        // Name resolution
        currentColorName,
        formattedCurrentColor,
        savedColorLabel,
        currentColorMeta,
        crownKey,
        canProposeName,
        // Saved colors
        savedColorStrings,
        onPaletteAddColor,
        onPaletteApply,
        // Parsing / setting
        parseColor,
        setCurrentColor,
        parseAndSetColor,
        parseAndSetColorDebounced,
        parseError,
        clearParseError,
        applyExternalColor,
        applyColorString,
        astEcho,
        gamutVerdict,
        // Random
        generateRandomColor,
        // Slider styles
        componentsSlidersStyle,
        currentColorComponentsFormatted,
        currentColorRanges,
        // Component updates
        updateToColorSpace,
        updateColorComponent,
        // App-level entry points
        resetToDefaults,
        restoreFromStorage,
    };
}

export type UseColorPipelineReturn = ReturnType<typeof useColorPipeline>;
