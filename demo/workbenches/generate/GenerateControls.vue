<script setup lang="ts">
import { computed, inject, ref } from "vue";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@mkbabb/glass-ui/select";
import { Slider } from "@mkbabb/glass-ui/slider";
import { Label } from "@mkbabb/glass-ui/label";
import { Button } from "@mkbabb/glass-ui/button";
import { Surface } from "@mkbabb/glass-ui/surface";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@mkbabb/glass-ui/tooltip";
import { RefreshCw, Save, Copy, Pipette } from "@lucide/vue";
import { useClipboard, writeClipboard } from "@mkbabb/glass-ui/dom";
// X-W4 · X.W4.b (CC-047) — the producer's published field composition
// (`@mkbabb/glass-ui/labeled-field`, 7.0.0): `controlLabelable: false` for the
// non-labelable combobox root, and the slot's `labelledBy` names the trigger, so
// the marginalia captions below stop floating unassociated and the duplicated
// literal `aria-label` retires.
import { LabeledField } from "@mkbabb/glass-ui/labeled-field";
import SwatchHoverMenu from "../../shared/ui/SwatchHoverMenu.vue";
import { COLOR_MODEL_KEY } from "../../color-session/keys";
import PaletteNameInput from "../../shared/ui/PaletteNameInput.vue";
// T.W6 · W6-4→N (T-17, the intra-wave single-writer clause): Lane D authored
// the chip module + spec; the GenerateControls consume routes through Lane
// N's queue — recorded in both lane logs.
import { PreviewStrip } from "../../shared/ui/color-chips";
import { formatCssCaption } from "../../color-session/format-color";
import { useColorGeneration } from "./composables/useColorGeneration";
// U.W-DEMO · U-F47: the pure generation core relocated DOWN to the shared color
// layer; the feature consumes it UP-from-shared (feature → shared, correct).
import {
    generatePalette,
    PRESET_NAMES,
    HARMONY_NAMES,
    GENERATION_PRESETS,
    HARMONY_DEFS,
} from "../../color-session/generate-color";
import type { PresetName, HarmonyName } from "../../color-session/generate-color";
import type { AcceptableValue } from "reka-ui";
import { usePanePopups } from "../../shell/usePanePopups";
import { enumCodec, numberCodec, useUrlState } from "../../shell/urlState";
import "../../shared/ui/swatch-band.css";

// A2-VA-L2-11 — this pane's popups close when the pane deactivates.
const popups = usePanePopups();

const {
    preset,
    harmony,
    count,
    seed,
    palette,
    regenerate,
} = useColorGeneration();

// The address carries what reproduces the palette: preset, harmony, count and
// the seed. The seed has no default (it is drawn per visit), so it is always
// written, and a link without one keeps this visit's.
useUrlState(["generate"], [
    { key: "preset", state: preset, codec: enumCodec(PRESET_NAMES), fallback: () => "vibrant", history: "push" },
    { key: "harmony", state: harmony, codec: enumCodec(HARMONY_NAMES), fallback: () => "golden", history: "push" },
    { key: "count", state: count, codec: numberCodec(1, 12), fallback: () => 5, history: "replace" },
    { key: "seed", state: seed, codec: numberCodec(0, 0xffffffff), history: "push" },
]);

// T.W6 · W6-5 (T-16/F2): the save carries the plate's own name — the bench
// title is provenance FOR the save, never display-only chrome. (The pane's
// `createPalette` name-wire is its owner's one-liner; recorded in the lane
// record — this emit is already truthful.)
const emit = defineEmits<{
    save: [colors: string[], name: string];
}>();

const paletteName = ref("Generated palette");

/** The count's range, and a mark at each count (O60 H: the stops as dots). */
const COUNT_MIN = 1;
const COUNT_MAX = 12;
const COUNT_MARKS = Array.from({ length: COUNT_MAX - COUNT_MIN + 1 }, (_, i) => COUNT_MIN + i);

/** The seed as fixed-width hex — Regenerate's hover gloss. */
const seedHex = computed(() => seed.value.toString(16).padStart(8, "0"));

function onPresetChange(value: AcceptableValue) {
    preset.value = value as PresetName;
}

function onHarmonyChange(value: AcceptableValue) {
    harmony.value = value as HarmonyName;
}

function capitalize(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ");
}

// T-17 · the F5 TRUTH LAW (seed-exact strips): each option row previews the
// EXACT palette selecting it yields — `generatePalette` is pure and
// mulberry32-seeded, so the strip and the future selection are the same
// bytes. Computed only while the SelectContent renders (it unmounts closed
// — the ColorSpaceSelector precedent), so zero rest cost; 10 rows × 5-12
// library generations is sub-millisecond. A preview that lies (random per
// open, or a canned swatch) is worse than none.
function presetStops(candidate: PresetName): string[] {
    return generatePalette(count.value, candidate, harmony.value, seed.value);
}

function harmonyStops(candidate: HarmonyName): string[] {
    return generatePalette(count.value, preset.value, candidate, seed.value);
}

function save() {
    emit("save", [...palette.value], paletteName.value);
}

async function copyColors() {
    await writeClipboard(palette.value.join(", "));
}

/** Per-swatch copy — the specimen face's one direct verb; the copied swatch
 *  shows a check (and its name reads "Copied …") for a beat. */
// Glass's scope-owned clipboard status (the gradient easing rows' idiom): the
// tick clears itself when the status resets — no local timer.
const { status: swatchCopyStatus, copy } = useClipboard({ resetMs: 1200 });
const lastCopied = ref<number | null>(null);
const copiedIndex = computed(() =>
    swatchCopyStatus.value === "success" ? lastCopied.value : null,
);
async function copyColor(css: string, i: number) {
    lastCopied.value = i;
    await copy(css);
}

/** O16 (owner [66], "these should have proper palette hovers"): a generated
 *  swatch wears the palette swatch's hover card (SwatchHoverMenu, the one
 *  hover idiom of the palette cards): its value, and its two verbs. */
const hoverIndex = ref<number | null>(null);
function setHover(open: boolean, i: number) {
    if (open) hoverIndex.value = i;
    else if (hoverIndex.value === i) hoverIndex.value = null;
}
const pipeline = inject(COLOR_MODEL_KEY, null);
function useColor(css: string) {
    pipeline?.applyColorString(css);
    hoverIndex.value = null;
}

defineExpose({ regenerate, save, copyColors });
</script>

<template>
    <div class="flex flex-col gap-4">
        <!-- T.W6 · W6-5 (T-16 / t-misc-elements F2): THE SPECIMEN PLATE owns
             its chrome. F8's hierarchy-inversion finally lands as written —
             the verb lives ON the plate it acts on (name — count — regenerate
             — actions), the seed is the plate's bench note (provenance, like
             a specimen label), and the orphan toolbar row is DEAD. The plate
             is the rung-2 WELL species (Q4: PaletteCard → well), an
             instrument fixture — static at rest, never a clickable catalog
             card. NO card-level overflow clip (S.W5-10 / T-45 class): the
             strip clips its OWN corners. -->
        <section
            data-generate-plate
            aria-label="Generated palette"
            class="rounded-card border border-card-edge bg-well min-w-0"
        >
            <!-- X-DS pass 1 (V1C-07): the full-bleed header strip is gone — it
                 drew the same colours a third time (strip, swatch row, count
                 rail) and meant nothing the swatches do not. The title opens
                 the plate. -->
            <!-- Plate chrome: the name is the plate title, editable in place
                 through the app's one name field (A2-VA-L1-14). X-DS pass 4
                 (V4C-09) and pass 6 (V6C-12) kept the verbs on the title's row
                 and stepped the name down a rung below `sm`; pass 8 supersedes
                 both. -->
            <!-- X-DS pass 8 (V3C-03): the name has the row to itself, so the
                 plate's title is never the one element cut short (the verb
                 cluster beside it left ~190 px at 1440 and clipped the at-rest
                 default). One display voice at every width: the max-sm step to
                 `text-body` swapped the family as well as the size, and with the
                 whole row the default fits at 390 on the same rung. -->
            <div class="px-3 py-2.5 flex items-center min-w-0">
                <!-- A2-VA-L1-14: the plate title is the app's one name field
                     (shared/ui/PaletteNameInput, live mode) in the title voice. -->
                <PaletteNameInput
                    v-model="paletteName"
                    class="flex-1"
                    input-class="font-display font-medium text-subheading"
                />
            </div>

            <!-- O16 (owner [66]): each swatch wears the palette hover card
                 (SwatchHoverMenu): its value, Use and Copy; the native `title`
                 box it showed is gone. -->
            <!-- Specimen swatches — each a direct copy verb (the catalog
                 card's popover-copy, collapsed to one honest click; the
                 dead add/edit emits die with the borrowed card). WR-6 / T-54:
                 the plain rounded-rects join the ruled WatercolorDot register
                 (the 9-consumer species) — the button stays the copy-verb
                 seat (`tag="button"`), the dot its organic face, seeded stable
                 per (color,i). T-28's outline law rides: NO geometric focus
                 ring on the organic edge (the filled-dot register — rings ride
                 the silhouette via the producer P5 register, or do not exist —
                 the MixSourceSelector precedent). X-DS pass 9 (V9C-07): the
                 cells share the well's width (SwatchButton `fill`), so the
                 result leads the plate rather than sitting under half of it.
                 Legibility at a collision seed (a swatch near the field) wants
                 the dot's own P5 solid-ring register, which glass does not
                 ship at this size — cited to glass (O-87), never a geometric
                 ring here. -->
            <!-- color-40 L-7: the row is the plate's swatch band, a ground of
                 its own under the colours. O60 G (the owner, 23 Nov: "improve
                 the UX, toolbar should be the bottom right corner, and the
                 background better and more glassy"): the band is glass's wash
                 plate, still the well's foot edge to edge (static: it samples
                 no backdrop, so no blur sits inside the card's), and the
                 plate's verbs are one small glass toolbar seated in its
                 bottom-right corner, where a row of their own used to be.
                 The tray wears glass's wash tier by its class (static, as
                 the Surface would set it) rather than being a `<Surface>`,
                 so the swatches are this component's own children, not a
                 slot: a Colors step then mounts its new swatch inside the
                 step's own update, ahead of the count's figure and the
                 scrubber, and each new swatch's press spring reads glass's
                 tempo on a page with nothing yet to lay out. In a Surface's
                 slot they mounted after those writes, and each read forced a
                 layout (O60 H repair: 10 to 14 ms a step at 4x). -->
            <div
                class="generate-tray glass-wash"
                data-surface="glass"
                data-backdrop-mode="static"
            >
                <div class="generate-swatches flex flex-wrap gap-1.5 min-w-0">
                <!-- A2-VA-L1-15: the app's one SwatchButton; its `done` check
                     is the copy verb's verdict. -->
                <SwatchHoverMenu
                    v-for="(css, i) in palette"
                    :key="i"
                    :color="css"
                    size="fill"
                    :seed="`gen-${css}-${i}`"
                    :done="copiedIndex === i"
                    :label="copiedIndex === i ? `Copied ${formatCssCaption(css)}` : `Copy ${formatCssCaption(css)}`"
                    :open="hoverIndex === i"
                    class="generate-swatch flex-1 basis-0 max-w-20"
                    @update:open="(open: boolean) => setHover(open, i)"
                    @press="copyColor(css, i)"
                >
                    <template #actions>
                        <span class="px-1.5 text-mono-small tabular-nums whitespace-nowrap">{{ formatCssCaption(css) }}</span>
                        <Button
                            icon-only
                            emphasis="quiet"
                            size="sm"
                            :aria-label="`Use ${formatCssCaption(css)} as the current colour`"
                            @click="useColor(css)"
                        >
                            <Pipette class="w-4 h-4" aria-hidden="true" />
                        </Button>
                        <Button
                            icon-only
                            emphasis="quiet"
                            size="sm"
                            :aria-label="`Copy ${formatCssCaption(css)}`"
                            @click="copyColor(css, i)"
                        >
                            <Copy class="w-4 h-4" aria-hidden="true" />
                        </Button>
                    </template>
                </SwatchHoverMenu>
                </div>

                <!-- The plate's verbs, one glass toolbar in the tray's
                     bottom-right corner. The seed Regenerate re-rolls is its
                     tooltip, not a standing line (restraint 2026-11-09, C-100);
                     Save and Copy name themselves the same way. -->
                <TooltipProvider :delay-duration="300">
                    <Surface
                        tier="wash"
                        backdrop-mode="static"
                        role="group"
                        aria-label="Palette actions"
                        class="generate-toolbar"
                    >
                        <Tooltip>
                            <TooltipTrigger as-child>
                                <Button
                                    emphasis="text"
                                    size="sm"
                                    aria-label="Regenerate"
                                    class="generate-tool gap-2 font-medium"
                                    @click="regenerate()"
                                >
                                    <RefreshCw class="w-4 h-4" aria-hidden="true" />
                                    <span class="max-sm:sr-only" aria-hidden="true">Regenerate</span>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent class="text-mono-small" data-generate-seed>Seed {{ seedHex }}</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                            <TooltipTrigger as-child>
                                <Button
                                    icon-only
                                    emphasis="text"
                                    size="sm"
                                    aria-label="Save palette"
                                    class="generate-tool"
                                    @click="save"
                                >
                                    <Save class="w-4 h-4" aria-hidden="true" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>Save palette</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                            <TooltipTrigger as-child>
                                <Button
                                    icon-only
                                    emphasis="text"
                                    size="sm"
                                    aria-label="Copy all colors"
                                    class="generate-tool"
                                    @click="copyColors"
                                >
                                    <Copy class="w-4 h-4" aria-hidden="true" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>Copy all colors</TooltipContent>
                        </Tooltip>
                    </Surface>
                </TooltipProvider>
            </div>
        </section>

        <!-- Marginalia: preset & harmony. W5-7 — the permanent subtitles died;
             the dropdown's own #description rows tell the story on demand. -->
        <div class="grid grid-cols-2 gap-3">
            <LabeledField label="Preset" :control-labelable="false" v-slot="{ labelledBy }">
                <Select v-bind="popups.bind('preset')" :model-value="preset" @update:model-value="onPresetChange">
                    <SelectTrigger class="h-(--control-h-sm)" :aria-labelledby="labelledBy">
                        <SelectValue />
                    </SelectTrigger>
                    <!-- B.W1 width, re-verified at the T-17 chip landing (F7:
                         keep the width comments honest): 17rem seats the
                         golden-plate chip + the longest description. -->
                    <SelectContent class="min-w-[17rem]">
                        <SelectItem
                            v-for="p in PRESET_NAMES"
                            :key="p"
                            :value="p"
                        >
                            <!-- P9-R5: the NAME lane joins the dropdown family's
                                 DISPLAY voice (the ColorSpaceSelector precedent,
                                 weight-inherited 400 per T-40) — the bare-sans
                                 name-lane fork is closed; the description lane
                                 stays micro sans. -->
                            <span class="font-display">{{ capitalize(p) }}</span>
                            <!-- T-17/F5+F7: chip leading, description after —
                                 the strip is the row's own seed-exact truth. -->
                            <template #description>
                                <span class="flex items-center gap-2 min-w-0">
                                    <PreviewStrip :stops="presetStops(p)" />
                                    <span class="text-micro text-muted-foreground">{{ GENERATION_PRESETS[p].description }}</span>
                                </span>
                            </template>
                        </SelectItem>
                    </SelectContent>
                </Select>
            </LabeledField>

            <LabeledField label="Harmony" :control-labelable="false" v-slot="{ labelledBy }">
                <Select v-bind="popups.bind('harmony')" :model-value="harmony" @update:model-value="onHarmonyChange">
                    <SelectTrigger class="h-(--control-h-sm)" :aria-labelledby="labelledBy">
                        <SelectValue />
                    </SelectTrigger>
                    <!-- B.W1 width, re-verified at the T-17 chip landing (F7):
                         17rem seats the chip + "Base + two flanking
                         complements", the family's longest line. -->
                    <SelectContent class="min-w-[17rem]">
                        <SelectItem
                            v-for="h in HARMONY_NAMES"
                            :key="h"
                            :value="h"
                        >
                            <!-- P9-R5: the NAME lane joins the display voice. -->
                            <span class="font-display">{{ capitalize(h) }}</span>
                            <!-- T-17/F5+F7: chip leading, description after. -->
                            <template #description>
                                <span class="flex items-center gap-2 min-w-0">
                                    <PreviewStrip :stops="harmonyStops(h)" />
                                    <span class="text-micro text-muted-foreground">{{ HARMONY_DEFS[h].description }}</span>
                                </span>
                            </template>
                        </SelectItem>
                    </SelectContent>
                </Select>
            </LabeledField>
        </div>

        <!-- Count. X-DS pass 2 (V2C-02): the app's ONE scalar row — the name
             left, the value right in mono tabular figures, the track below.
             X-DS pass 8 (V3C-05): ONE count control. The generated swatches
             painted as the track (content-as-track) set "Colors" in a second
             voice from Extract's, with a thumb that sat mid-segment rather than
             on a count. The swatches already show on the plate above, so the
             count is glass's scrubber at the `sm` rung, Extract's idle
             register. SS8-0705 (EC-16): the row carries its O-18 hook, so the
             contrast census reads this RANGE as it reads Extract's twin. -->
        <!-- O60 H (the owner, 23 Nov: "thicker, shorter slider. with stops as
             dots"): the count is a short, thicker bar (glass's `lg` rung, the
             rung the order places for the discrete sliders and the Gradient
             page's Direction wears; 16rem at most) whose counts are glass's
             value marks, a dot at each between the rail's ends; the fill
             passes over the dots it has reached. -->
        <div data-o18="generate-count" class="generate-count flex flex-col gap-1 w-full min-w-0">
            <div class="flex items-center justify-between gap-2">
                <Label>Colors</Label>
                <span class="text-mono-small plate-ink tabular-nums">{{ count }}</span>
            </div>
            <Slider
                aria-label="Number of colors"
                variant="scrubber"
                size="lg"
                :model-value="[count]"
                :min="COUNT_MIN"
                :max="COUNT_MAX"
                :step="1"
                :marks="COUNT_MARKS"
                class="w-full"
                @update:model-value="(v: number[] | undefined) => { if (v?.[0] !== undefined) count = v[0]; }"
            />
        </div>
    </div>
</template>

<style scoped>
/* X-DS pass 8 (V3C-03): the name field sits ON the plate's rung-2 well, so it
 * wears the well (shell.css seats `--input-on-glass` at the well tone for
 * fields on glass; on a well that laid a second tone step, the heaviest fill
 * on the card). Token only — glass's field edge stays (O-87). */
[data-generate-plate] {
    --input-on-glass: transparent;
}
/* O60 G: the tray is the plate's foot, on the card's inner corners (the band
 * recipe), now glass's wash plate: its own translucent fill over the well, no
 * backdrop sampled. The swatches take the row and the toolbar its corner: they
 * share one line where both fit (a desk) and the toolbar drops to its own line,
 * still bottom-right, where they do not (a phone). */
.generate-tray {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 0.5rem 0.75rem;
    padding: 0.5rem 0.5rem 0.5rem 0.75rem;
    /* the band, not a second box: edge to edge in the well, on its inner
     * corners, one hairline (the plate's own rim) where it meets the title */
    border-width: 1px 0 0;
    border-radius: 0 0 calc(var(--radius-card) - 1px) calc(var(--radius-card) - 1px);
}
.generate-swatches {
    flex: 1 1 15rem;
    padding-block: 0.25rem;
}
.generate-toolbar {
    margin-inline-start: auto;
    display: flex;
    align-items: center;
    gap: 0.125rem;
    padding: 0.125rem;
    border-radius: var(--radius-control);
}
/* The tools ride the toolbar's own plate, so each is a text-rung seat. */
.generate-tool {
    color: var(--foreground);
}

/* O60 H: shorter. Twelve counts want about 20 px each, not the card's width. */
.generate-count {
    max-inline-size: 16rem;
}
/* A phone's finger target: glass's 44 px floor, seated as the `sm` rung's
 * (foundation.css, THE SCALAR SLIDERS' TOUCH TARGET), the row's pitch kept:
 * the band reaches past the track by the same amount above and below. */
@media (pointer: coarse) {
    .generate-count :deep([data-slot="slider"]) {
        --slider-touch-target: 2.75rem;
        min-block-size: var(--slider-touch-target);
        margin-block: calc((var(--slider-track-height) - var(--slider-touch-target)) / 2);
    }
}
</style>
