<template>
    <!-- c60s (FIFTY-THIRD N): "more interactive". The colour mixed toward a
         partner in this space, against the same mix in a reference space,
         drawn by value.js (`sampleColorRamp`); the code block below prints
         the same call. Kelvin has no partner to mix with: it shows its own
         curve, even in mireds, with the colour's temperature marked.
         Repair: each strip is one gradient through its samples (two style
         writes a frame under a drag, where 58 cells of three registered
         colours were 174), and a new choice crossfades it (fade.ts). -->
    <section ref="root" class="space-mix" data-mix :data-mix-space="space" :aria-labelledby="headId">
        <h2 :id="headId" class="about-head font-display text-subheading">
            {{ space === "kelvin" ? "Along the curve" : "Mixing" }}
        </h2>

        <template v-if="space === 'kelvin'">
            <figure class="mix-figure">
                <div class="mix-strip mix-strip--locus" role="img" :aria-label="locusName" :style="{ backgroundImage: band(locus) }">
                    <span class="locus-mark" :style="{ insetInlineStart: `${locusAt * 100}%` }" aria-hidden="true" />
                </div>
                <figcaption class="mix-ends">
                    <span>1000 K</span>
                    <span class="mix-now">{{ kelvinNow }} K</span>
                    <span>20,000 K</span>
                </figcaption>
            </figure>
        </template>

        <template v-else>
            <div class="mix-controls">
                <ToggleGroup
                    type="single"
                    aria-label="Mix toward"
                    :model-value="partner"
                    @update:model-value="pickPartner"
                >
                    <ToggleGroupItem
                        v-for="p in PARTNERS"
                        :key="p.id"
                        :value="p.id"
                        :aria-label="`Mix toward ${p.name.toLowerCase()}`"
                    >
                        <span class="mix-dot" :style="{ backgroundColor: partnerCss(p.id) }" aria-hidden="true" />
                        {{ p.name }}
                    </ToggleGroupItem>
                </ToggleGroup>
                <ToggleGroup
                    v-if="polar"
                    type="single"
                    aria-label="Hue path"
                    :model-value="hue"
                    @update:model-value="pickHue"
                >
                    <ToggleGroupItem
                        v-for="m in HUE_METHODS"
                        :key="m"
                        :value="m"
                        :aria-label="`Hue path: ${m}`"
                    >
                        {{ m[0]!.toUpperCase() + m.slice(1) }}
                    </ToggleGroupItem>
                </ToggleGroup>
            </div>
            <figure class="mix-figure">
                <div v-for="row in rows" :key="row.id" class="mix-row" :data-mix-row="row.id">
                    <span class="mix-label">{{ row.label }}</span>
                    <div
                        class="mix-strip"
                        role="img"
                        :aria-label="`Mixed in ${row.label}: ${row.cells[0]} to ${row.cells[row.cells.length - 1]}`"
                        :style="{ backgroundImage: row.band }"
                    >
                        <span class="mix-fade" aria-hidden="true" />
                    </div>
                </div>
            </figure>
        </template>
    </section>
</template>

<script setup lang="ts">
import { computed, useId, useTemplateRef, watch } from "vue";
import { ToggleGroup, ToggleGroupItem } from "@mkbabb/glass-ui/toggle-group";
import { convertColor, kelvin, toHex, type AnyColor, type HueInterpolationMethod, type SpaceId } from "@mkbabb/value.js/color";
import { resolveColorSpace, type DisplayColorSpace } from "../../color-session/color-model";
import { spaceLabel } from "../../color-session/space-catalog";
import { mixRamp, partnerFor, POLAR, type Partner } from "./space-code";
import { stopsToGradient } from "../../shared/ui/color-chips/sample";
import { useHeldOffScreen } from "./useHeldOffScreen";
import { fade } from "./fade";

const props = defineProps<{
    space: DisplayColorSpace;
    color: AnyColor;
    label: string;
}>();
const partner = defineModel<Partner["id"]>("partner", { required: true });
const hue = defineModel<HueInterpolationMethod>("hue", { required: true });

const PARTNERS: readonly { id: Partner["id"]; name: string }[] = [
    { id: "white", name: "White" },
    { id: "black", name: "Black" },
    { id: "opposite", name: "Opposite" },
    { id: "blue", name: "Blue" },
];
const HUE_METHODS: readonly HueInterpolationMethod[] = ["shorter", "longer", "increasing", "decreasing"];
const CELLS = 29;

const headId = useId();
const root = useTemplateRef<HTMLElement>("root");
const polar = computed(() => POLAR.has(props.space));

// The figure follows the picker where it is seen; out of sight it holds
// through a drag and takes the settled color when the drag ends.
const { shown: color, seen, live } = useHeldOffScreen(computed(() => props.color), root, () => props.space);

/** A single-choice group may be emptied by re-pressing the held item; only a named choice is taken. */
function pickPartner(value: unknown) {
    if (typeof value === "string" && PARTNERS.some((p) => p.id === value)) partner.value = value as Partner["id"];
}
function pickHue(value: unknown) {
    if (typeof value === "string" && (HUE_METHODS as readonly string[]).includes(value)) hue.value = value as HueInterpolationMethod;
}

const hex = (c: AnyColor) => {
    const out = toHex(c, { gamut: "clip" });
    return out.ok ? out.value : "transparent";
};

/**
 * One gradient through the samples, each at the centre of its share of the
 * strip, so the band reads smooth while every sample stays where value.js
 * put it (the ends hold their sample over half a share), written by the
 * one gradient serializer. The stops are bytes, so the band blends between
 * neighbours in sRGB, as a cell's halves did.
 */
function band(cells: readonly string[]): string {
    const n = cells.length;
    return stopsToGradient(cells.map((c, i) => `${c} ${(((i + 0.5) / n) * 100).toFixed(3)}%`)) ?? "none";
}
const partnerCss = (id: Partner["id"]) => `rgb(${partnerFor(id, color.value).bytes.join(" ")})`;

/**
 * Mixed in this space, against a reference: sRGB, or Oklab for the sRGB
 * spaces themselves. Kelvin draws its curve instead and mixes nothing: a
 * ramp walked in kelvin searches the locus for every sample (65 ms a ramp at
 * a desk, every time the colour moved, on- or off-screen).
 */
const rows = computed(() => {
    if (props.space === "kelvin") return [];
    const own: SpaceId = resolveColorSpace(props.space);
    const reference: SpaceId = own === "rgb" ? "oklab" : "rgb";
    const p = partnerFor(partner.value, color.value);
    const converted = convertColor(color.value, own);
    if (!converted.ok) return [];
    const from = converted.value as AnyColor;
    const ownCells = mixRamp(own, from, p, CELLS, hue.value).map(hex);
    const referenceCells = mixRamp(reference, from, p, CELLS, "shorter").map(hex);
    return [
        { id: "own", label: props.label, cells: ownCells, band: band(ownCells) },
        { id: "reference", label: spaceLabel(reference === "rgb" ? "rgb" : "oklab").replace("RGB", "sRGB"), cells: referenceCells, band: band(referenceCells) },
    ];
});

// A new partner, hue path or settled color crossfades each strip from the
// band it showed: its fade layer takes the old band and fades out over the
// new one. A blend of two sRGB gradients is the gradient of the blended
// stops, so this is each sample's own tween. Under a drag the strip follows
// 1:1 and nothing fades; out of sight nothing needs to.
const fading = new WeakMap<Element, Animation>();
watch(
    () => rows.value.map((row) => row.band),
    (next, prev) => {
        if (live.value || !seen.value || !root.value) return;
        root.value.querySelectorAll<HTMLElement>(".mix-strip").forEach((strip, i) => {
            const from = prev[i];
            const layer = strip.querySelector<HTMLElement>(".mix-fade");
            if (!layer || !from || from === next[i]) return;
            fading.get(layer)?.cancel();
            layer.style.backgroundImage = from;
            const run = fade(layer, 1, 0, "change");
            if (run) fading.set(layer, run);
        });
    },
    { flush: "post" },
);

// ── Kelvin: the black-body curve, even in mireds (10⁶ / T). ──
const MIRED_HOT = 1e6 / 20000;
const MIRED_COLD = 1e6 / 1000;
const locus = computed(() =>
    Array.from({ length: 48 }, (_, i) => {
        const mired = MIRED_COLD - ((MIRED_COLD - MIRED_HOT) * i) / 47;
        const made = kelvin(Math.round(1e6 / mired));
        return made.ok ? hex(made.value) : "transparent";
    }),
);
const kelvinValue = computed(() => {
    const k = color.value.channels[0];
    return typeof k === "number" ? k : 6500;
});
const locusAt = computed(() => {
    const mired = 1e6 / Math.min(20000, Math.max(1000, kelvinValue.value));
    return (MIRED_COLD - mired) / (MIRED_COLD - MIRED_HOT);
});
const kelvinNow = computed(() => Math.round(kelvinValue.value).toLocaleString("en-US"));
const locusName = computed(() => `The black-body curve from 1000 K to 20,000 K, marked at ${kelvinNow.value} K`);
</script>

<style scoped>
.space-mix {
    container: space-mix / inline-size;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--phi-2);
}
/* The heading speaks the app's resting-plate accent, held through a drag. */
.about-head {
    margin: 0;
    color: var(--accent-live, inherit);
    font-weight: var(--type-weight-display);
}
.mix-controls {
    display: flex;
    flex-wrap: wrap;
    gap: var(--phi-1) var(--phi-2);
}
.mix-controls :deep([role="group"]) {
    flex-wrap: wrap;
}
.mix-dot {
    display: inline-block;
    inline-size: 0.75em;
    block-size: 0.75em;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--foreground) 22%, transparent);
}
.mix-figure {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--phi-1);
    margin: 0;
}
.mix-row {
    display: grid;
    grid-template-columns: 6.5em minmax(0, 1fr);
    align-items: center;
    gap: var(--phi-0) var(--phi-1);
}
/* On a narrow card the strip takes the whole measure and its name sits
   above it: the band is the figure. Each choice of four then stands as a
   two by two sized to its longest word, rather than three and a straggler;
   the buttons keep their content's width, never the card's (FIFTY-THIRD M). */
@container space-mix (inline-size < 30rem) {
    .mix-row {
        grid-template-columns: minmax(0, 1fr);
    }
    .mix-controls :deep(.toggle-group) {
        display: grid;
        grid-template-columns: repeat(2, max-content);
    }
}
.mix-label {
    font-family: var(--font-text);
    font-size: max(0.875rem, var(--type-small));
    color: var(--ink-muted, var(--muted-foreground));
}
/* The strip is the data: one band through its samples on a rounded plate. */
.mix-strip {
    position: relative;
    block-size: 2.75rem;
    border-radius: var(--radius-panel, 0.75rem);
    box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--foreground) 12%, transparent);
}
/* The band it showed, laid over a new one while it fades out (the script).
   At rest it is clear. */
.mix-fade {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: inherit;
    opacity: 0;
    pointer-events: none;
}
.locus-mark {
    position: absolute;
    inset-block: -0.25rem;
    inline-size: 0.375rem;
    margin-inline-start: -0.1875rem;
    border-radius: 0.25rem;
    background: var(--foreground);
    box-shadow: 0 0 0 2px var(--card, var(--background));
    transition: inset-inline-start var(--duration-normal, 200ms) var(--ease-standard, ease);
}
:root[data-colour-live] .locus-mark {
    transition: none;
}
.mix-ends {
    display: flex;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: max(0.875rem, var(--type-small));
    font-variant-numeric: tabular-nums;
    color: var(--ink-muted, var(--muted-foreground));
}
.mix-now {
    color: var(--foreground);
}
</style>
