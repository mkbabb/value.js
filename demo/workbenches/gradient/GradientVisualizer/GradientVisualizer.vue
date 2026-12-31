<script setup lang="ts">
import { computed, inject, ref, shallowRef, watch } from "vue";
import { Slider } from "@mkbabb/glass-ui/slider";
import { SegmentedTabs } from "@mkbabb/glass-ui/tabs";
import { Check, Copy } from "@lucide/vue";
import { useClipboard } from "@mkbabb/glass-ui/dom";
import { Label } from "@mkbabb/glass-ui/label";
import { DockControl } from "@mkbabb/glass-ui/dock";
import GradientStopRail from "./GradientStopRail.vue";
import GradientStopInspector from "./GradientStopInspector.vue";
import GradientCodeEditor from "./GradientCodeEditor.vue";
import GradientEasingEditor from "./GradientEasingEditor.vue";
import { seededStops, useGradientModel } from "../composables/useGradientModel";
import { useGradientCSS } from "../composables/useGradientCSS";
import type { GradientModelState, GradientSampleSource, GradientStop, GradientType } from "../model/types";
import { afterPaint } from "../../../shell/afterPaint";
import InterpolationFields from "../../../shared/ui/InterpolationFields.vue";
import { LIBRARY_PORT_KEY } from "../../../palettes";
import { useReducedFade } from "../../../shell/reducedFade";
import { useRenderFade } from "../composables/useRenderFade";
import {
    enumCodec,
    hueMethodCodec,
    interpolationSpaceCodec,
    numberCodec,
    useUrlState,
} from "../../../shell/urlState";
import { stopsCodec, stopsHistory } from "../model/stopsUrl";

const pm = inject(LIBRARY_PORT_KEY);

const {
    type,
    direction,
    stops,
    interpolationSpace,
    hueMethod,
    modelState,
    coalescedCSS,
    railRampCSS,
    mintStop,
    resetStops,
    canRemove,
    removeStop,
    setStopPosition,
    setStopEasing,
    setStopColor,
    setStopsFromColors,
    applyCSS,
} = useGradientModel();

// The address carries the whole gradient: type, angle, stops (with their
// easings), and the space and hue method it travels through.
useUrlState(["gradient"], [
    {
        key: "gt",
        state: type,
        codec: enumCodec(["linear", "radial", "conic"] as const),
        fallback: () => "linear" as const,
        history: "push",
    },
    { key: "ga", state: direction, codec: numberCodec(0, 360), fallback: () => 90, history: "replace" },
    { key: "stops", state: stops, codec: stopsCodec, fallback: seededStops, history: stopsHistory },
    { key: "gi", state: interpolationSpace, codec: interpolationSpaceCodec, fallback: () => "oklch", history: "push" },
    { key: "gh", state: hueMethod, codec: hueMethodCodec, fallback: () => "shorter", history: "push" },
]);

// THE EDITORS READ THE STOPS ONCE THE HAND LETS GO. A stop drag writes once
// per frame, and the rail and the render tile follow it live; the code well (a
// re-highlight), the easing editor and the inspector are not what the hand is
// watching, so they keep the stops the drag started from until the pointer is
// released, and take the new ones after the release's own frame has painted.
// A timer cannot stand for the release: on a phone two drag frames can lie
// further apart than any quiet interval, so it fired in the middle of the drag.
// Every other edit (a mint, a removal, an easing, a parse, a keyboard step, the
// inspector's own entry) reaches them at once.
const railDragging = ref(false);
const editorStops = shallowRef<GradientStop[]>(stops.value);
const readStops = () => {
    if (!railDragging.value) editorStops.value = stops.value;
};
watch(stops, readStops);
watch(railDragging, (live) => {
    if (!live) afterPaint(readStops);
});
const { simpleCSS } = useGradientCSS(
    computed<GradientModelState>(() => ({ ...modelState.value, stops: editorStops.value })),
);
// What the easing editor samples: the settled stops, the space and the hue
// method, and nothing else. It read the whole live model before, so each frame
// of a stop or an angle drag handed it a new object, re-rendered every closed
// row, and had its TransitionGroup measure them all.
const easingSource = computed<GradientSampleSource>(() => ({
    stops: editorStops.value,
    interpolationSpace: interpolationSpace.value,
    hueMethod: hueMethod.value,
}));
const editorStop = (id: string | undefined) =>
    editorStops.value.find((s) => s.id === id) ?? null;

/** The interpolation specimens' operands: this gradient's stops, in order. */
const operandColors = computed(() => editorStops.value.map((s) => s.cssColor));

// The selected stop is the visualizer's OWN state (X-W6 · X.W6.c — G4d): its
// one parent binds nothing, so a `defineModel` here was a local ref wearing a
// public-API costume.
const selectedStopId = ref<string | null>(null);

// FIFTY-THIRD I: three choices are three seats in view, not a menu behind a
// press (STUDY 2.3): one press to change the type. Below 640 px glass sets the
// seats' labels on its 12.2 px caption rung, under the 13 px floor (STUDY §8
// check 4; FORTY-SECOND A): there the seats take glass's own collapse to its
// Select (two presses, as production's select was), until glass gives the
// seats a phone size (judge B2; for glass). Its trigger takes glass's own
// select type and height, as the space and hue selects beside it have (the
// collapse sets it a step smaller, 14 px; for glass too).
const GRADIENT_TYPES: { value: GradientType; label: string }[] = [
    { value: "linear", label: "Linear" },
    { value: "radial", label: "Radial" },
    { value: "conic", label: "Conic" },
];
function onType(v: string | string[]) {
    const next = Array.isArray(v) ? v[0] : v;
    if (next === "linear" || next === "radial" || next === "conic") type.value = next;
}

// The angle's checkpoints: a dot every 45 degrees on the slider (his "stops
// as dots"); they mark, they never snap.
const ANGLE_MARKS = [0, 45, 90, 135, 180, 225, 270, 315, 360] as const;

// A radial render takes no angle (X.W12.u2 · UIA-V-147), so its row folds away
// (a tween, and a fade under reduced motion); for conic it is the sweep's start.
const takesAngle = computed(() => type.value !== "radial");
const angleRow = ref<HTMLElement | null>(null);
const { fadePresence, handoverHooks } = useReducedFade();
// The row's name: "From" for the conic sweep's start, "Direction" for a
// linear one. While the row shows, a new name is handed over in place (the
// morph family's hand-over form; under reduced motion its opacity alone), one
// word at a time, never swapped in one frame. A row folded away shows nothing:
// it takes its new name at once and comes back already wearing it (judge N1:
// from Radial, Conic's row came in reading "Direction" and turned to "From"
// inside its entrance). A row that folds away keeps the name it showed.
const angleLabel = ref(type.value === "conic" ? "From" : "Direction");
const labelHandsOver = ref(true);
watch(type, (next) => {
    if (next === "radial") return;
    const word = next === "conic" ? "From" : "Direction";
    if (word === angleLabel.value) return;
    const row = angleRow.value;
    labelHandsOver.value = !!row && Number(getComputedStyle(row).opacity) > 0;
    angleLabel.value = word;
});
const labelHooks = computed(() => (labelHandsOver.value ? handoverHooks.value : {}));
watch(takesAngle, (present) => fadePresence(angleRow.value, present));

// The hero changes its paint by a fade, never a cut (useRenderFade).
const heroWas = ref<HTMLElement | null>(null);
useRenderFade(heroWas, () => coalescedCSS.value);

// The inspector row shows the selected stop, and keeps showing the last one
// while it folds away on a deselect (a removed stop included: the model has
// already dropped it), so it leaves by shape rather than emptying first.
// Under reduced motion it fades in and out.
const shownStop = shallowRef<GradientStop | null>(null);
watch(
    () => editorStop(selectedStopId.value ?? undefined),
    (stop) => {
        if (stop) shownStop.value = stop;
    },
    { immediate: true },
);
const inspectorRow = ref<HTMLElement | null>(null);
watch(selectedStopId, (id, was) => {
    if (Boolean(id) !== Boolean(was)) fadePresence(inspectorRow.value, Boolean(id));
});

/** The inspector's colour: written through the model's own colour mutator. */
function onStopColor(id: string | undefined, css: string) {
    if (id) setStopColor(id, css);
}

// A bar press mints through the model's own mint path (X-W6 · X.W6.c): the
// model samples its ramp through the one sampling law and prints the stop in
// the one literal dialect — the visualizer no longer carries a second sampler.
// X.W12.u2 (UIA-V-373): the minted stop becomes the inspector's subject.
function onAddStop(position: number) {
    selectedStopId.value = mintStop(position);
}

// The one-line Fira verdict of the LAST editor parse (W5-11 / P0-1):
// null = applied; string = the explicit rejection reason.
const parseVerdict = ref<string | null>(null);

function onParseCSS(css: string) {
    // A successful parse re-seeds every interval to the `linear` preset
    // (easing-disposition §1.6/D3); the picker's two-way model follows the
    // complete replacement value directly.
    const result = applyCSS(css);
    parseVerdict.value = result.ok ? null : result.reason;
}

function seedFromPalette() {
    if (!pm) return;
    const colors = pm.savedPalettes.value[0]?.colors.map((c) => c.css);
    if (!colors) return;
    // `setStopsFromColors` validates every literal through the shipped
    // `parseCssColor` oracle and RETURNS its verdict; the seat surfaces the
    // reason in the same Fira line a bad paste lands in. No `try`/`catch`:
    // the oracle answers with a shape, and wrapping it would mask the answer.
    const seeded = setStopsFromColors(colors);
    parseVerdict.value = seeded.ok ? null : seeded.reason;
}

function resetGradient() {
    resetStops();
    type.value = "linear";
    direction.value = 90;
    interpolationSpace.value = "oklch";
    hueMethod.value = "shorter";
    parseVerdict.value = null;
}

// X.W12.u2 (UIA-V-145): the copy confirms itself on glass's scope-owned
// clipboard status (the easing rows' idiom), and says what it copies — the
// rendered CSS, easing baked in — rather than the editable source above it.
const { status: cssCopyStatus, copy } = useClipboard({ resetMs: 1400 });
async function copyCSS() {
    await copy(coalescedCSS.value);
}

defineExpose({ resetGradient, copyCSS, seedFromPalette });
</script>

<template>
    <div class="gradient-editor flex flex-col gap-4">
        <!-- ── The gradient, drawn true (FIFTY-THIRD I) ──
             The render (type and angle applied) leads the pane at its width:
             before, the true gradient lived only in a 96 px tile beside the
             selects, and the largest thing on the pane was the editing ramp,
             which is always the 90° projection. One sampling law feeds both;
             the hero paints the CSS-output truth (`coalescedCSS`) over the
             alpha checker, and a discrete change fades its old paint off. -->
        <div
            data-testid="gradient-render-tile"
            role="img"
            aria-label="Gradient render with type and direction applied"
            class="gradient-render-tile gradient-hero relative rounded-card"
            :style="{ '--tile-render': coalescedCSS }"
        >
            <span ref="heroWas" class="render-was" aria-hidden="true" />
        </div>

        <!-- ── The stops ── the editing ramp under the render, the stops
             bordering its lower edge (his [62]), and the selected stop's row.
             R-08: no "Stops" title; it is plainly the stops. -->
        <section class="gradient-stops flex flex-col gap-2" aria-label="Stops">
            <GradientStopRail
                :stops="stops"
                :can-remove="canRemove"
                :rail-ramp="railRampCSS"
                :interpolation-space="interpolationSpace"
                :hue-method="hueMethod"
                v-model:selected-id="selectedStopId"
                @update:position="setStopPosition"
                @dragging="railDragging = $event"
                @add="onAddStop"
                @remove="removeStop"
                v-slot="seat"
            >
                <!-- A2-VA-L1-11: the rail owns the stops, the selection, the
                     removal rule and the polite channel; the inspector row is
                     its own component, seated in the rail's slot, and grows in
                     and out with the selection. -->
                <div
                    ref="inspectorRow"
                    class="row-presence"
                    :data-present="seat.selectedStop ? '' : undefined"
                    :inert="!seat.selectedStop"
                >
                    <GradientStopInspector
                        :stop="shownStop"
                        :index="seat.selectedIndex"
                        :count="seat.count"
                        :refusal="seat.removalRefusal"
                        :notice="seat.notice"
                        @position="seat.commitPosition"
                        @color="(css: string) => onStopColor(seat.selectedStop?.id, css)"
                        @remove="seat.requestRemove()"
                    />
                </div>
            </GradientStopRail>
        </section>

        <!-- ── The shape: the type as three seats, the angle as a short,
             thick slider with a dot every 45 degrees (FIFTY-THIRD H/I). On a
             wide pane they share a row and a radial type fades the angle out
             in place; on a narrow one they stack and the angle's row folds. -->
        <div class="gradient-shape-host">
        <div class="gradient-shape">
            <div class="type-row flex items-center gap-3 min-w-0">
                <!-- Under 640 px the seats collapse to glass's Select, which
                     shows only the value: the row is named as the angle's is,
                     in a seat as wide as the angle's name, so the select and
                     the slider start on one line. The seats name themselves. -->
                <Label class="type-label angle-label shrink-0">
                    <span class="angle-label__room" aria-hidden="true">Direction</span>
                    <span>Type</span>
                </Label>
                <SegmentedTabs
                    aria-label="Gradient type"
                    class="gradient-type"
                    :options="GRADIENT_TYPES"
                    :model-value="type"
                    :responsive="{ ariaLabel: 'Gradient type', triggerClass: 'text-dropdown h-(--control-h-sm)' }"
                    @update:model-value="onType"
                />
            </div>
            <div
                ref="angleRow"
                class="row-presence angle-presence"
                :data-present="takesAngle ? '' : undefined"
                :inert="!takesAngle"
            >
                <div class="angle-row flex items-center gap-3 min-w-0">
                    <!-- X-DS pass 1 (V1C-04): an inline field label speaks glass's plain label voice.
                         Its seat keeps the longer word's width, so the slider never moves. -->
                    <Label class="angle-label shrink-0">
                        <span class="angle-label__room" aria-hidden="true">Direction</span>
                        <Transition name="vj-morph" :css="labelHandsOver" v-bind="labelHooks">
                            <span :key="angleLabel" class="angle-label__word vj-morph-handover">{{ angleLabel }}</span>
                        </Transition>
                    </Label>
                    <Slider
                        class="angle-slider"
                        :aria-label="type === 'conic' ? 'Conic start angle' : 'Gradient direction'"
                        size="lg"
                        :marks="ANGLE_MARKS"
                        :model-value="[direction]"
                        :min="0"
                        :max="360"
                        :step="1"
                        :value-text="(v: number) => `${v} degrees`"
                        @update:model-value="
                            (v: number[] | undefined) => {
                                if (v?.[0] !== undefined) direction = v[0];
                            }
                        "
                    />
                    <!-- X-DS value pass 15 (V15C-06): the unit is spelled as the
                         CSS well spells it ("90deg"), one spelling per angle. -->
                    <span class="angle-readout plate-ink tabular-nums" aria-hidden="true">{{ direction }}deg</span>
                </div>
            </div>
        </div>
        </div>

        <!-- ── Interpolation ── the space and the hue arc, side by side. -->
        <h3 class="font-display text-subheading">Interpolation</h3>
        <!-- A2-VA-L1-3: the space + hue pair is the app's one
             InterpolationFields (shared with Mix): one label vocabulary, and
             the library-sampled specimens drawn with this gradient's stops.
             The band lays itself out by its own width (the sideways census,
             C-1): two fields side by side, each sized to its values. -->
        <div class="interp-host">
            <div class="interp-band grid gap-3">
                <InterpolationFields
                    v-model:space="interpolationSpace"
                    v-model:hue-method="hueMethod"
                    :operand-colors="operandColors"
                />
            </div>
        </div>

        <!-- ── Easing (R.W4 Lane D — the glass-ui <EasingPicker> consume;
             the accordion itself is GradientEasingEditor, W5-9) ── -->
        <template v-if="stops.length >= 2">
            <h3 class="font-display text-subheading">Easing</h3>
            <GradientEasingEditor
                :source="easingSource"
                @update-easing="setStopEasing"
            />
        </template>

        <!-- ── CSS ── R-08: no "CSS" title over plainly CSS. The copy seat
             sits in the well's bottom-right corner (FIFTY-THIRD G/I: "toolbar
             should be the bottom right corner"). -->
        <div class="gradient-css relative">
            <GradientCodeEditor
                :model-value="simpleCSS"
                :parse-verdict="parseVerdict"
                @parse="onParseCSS"
            />
            <DockControl
                compact
                class="gradient-css__copy"
                :aria-label="cssCopyStatus === 'success' ? 'Copied rendered CSS' : 'Copy rendered CSS (easing baked in)'"
                :title="cssCopyStatus === 'success' ? 'Copied' : 'Copy CSS'"
                @click="copyCSS"
            >
                <Check v-if="cssCopyStatus === 'success'" class="w-5 h-5" />
                <Copy v-else class="w-5 h-5" />
            </DockControl>
        </div>
    </div>
</template>

<style scoped>
/* ── The hero (FIFTY-THIRD I) ── the true render across the pane: about 16:9
   on a phone, wider and capped on a desk so the controls stay in view. Its
   paint stack is the owned material contract the rail uses (T.W6-2): the
   render is a border-box layer, no-repeat, over the alpha-checker ground, and
   the card's hairline is an inset ring, never a border. */
.gradient-hero {
    aspect-ratio: 16 / 9;
    max-block-size: 13rem;
    inline-size: 100%;
    background: var(--tile-render), var(--alpha-checker);
    background-origin: border-box;
    background-clip: border-box;
    background-repeat: no-repeat, repeat;
    background-size:
        100% 100%,
        16px 16px;
    box-shadow: inset 0 0 0 1px var(--card-edge);
    overflow: hidden;
}
/* On a desk the whole pane, the CSS well and its copy seat included, fits a
   900 px screen: the hero takes a sixth of the height, and sits a little closer
   to the ramp it is drawn from than the sections sit to each other. */
@media (min-width: 640px) {
    .gradient-hero {
        aspect-ratio: auto;
        block-size: clamp(8rem, 16vh, 12rem);
        margin-block-end: -0.375rem;
    }
}
/* ── The ramp and its stops ── the instrument under the render: a little
   shorter than it was (the render now carries the gradient), the stops larger
   and seated on its lower edge (`--rail-border`, GradientStopRail). */
.gradient-stops {
    --rail-seat-height: 2.5rem;
    --rail-border: 1;
    --rail-seat-size: 2rem;
    --rail-seat-face: 1.75rem;
}
@media (pointer: coarse) {
    .gradient-stops {
        --rail-seat-size: 2.25rem;
        --rail-seat-face: 2rem;
    }
}

/* ── The shape row ── the type's seats and the angle. Narrow: stacked, the
   angle's row folding (a row presence, utils.css). Wide: one row, and the
   angle only fades (it keeps its place, so nothing on the row moves). */
.gradient-shape-host {
    container: shape / inline-size;
}
.gradient-shape {
    display: grid;
    gap: 0.75rem;
    align-items: center;
}
.type-row {
    justify-self: start;
}
@media (min-width: 640px) {
    .type-label.angle-label {
        display: none;
    }
}
@container shape (min-width: 34rem) {
    .gradient-shape {
        grid-template-columns: auto minmax(0, 1fr);
        gap: 1.5rem;
    }
    .angle-presence,
    .angle-presence[data-present] {
        grid-template-rows: 1fr;
    }
}
/* The row's name: one cell, as wide as its longer word, the words handed over
   in it. */
.angle-label {
    display: inline-grid;
}
.angle-label > * {
    grid-area: 1 / 1;
}
.angle-label__room {
    visibility: hidden;
}
.angle-label__word {
    --vj-morph-scale: 0.9;
    transform-origin: left center;
}
/* A row arrives legible inside the 300 ms that reads as done (judge, should-fix
   2): its content fades in WITH the growth, not after it (the shared presence
   waits a fast beat before its fade, which left the stop's row unreadable for
   half a second). */
.row-presence[data-present] {
    transition:
        grid-template-rows var(--duration-normal) var(--ease-standard),
        opacity var(--duration-fast) var(--ease-decelerate) 60ms;
}
/* The angle: short and thick (FIFTY-THIRD H), its value set beside it at the
   readout's size. */
.angle-slider {
    flex: 1 1 auto;
    min-inline-size: 0;
    max-inline-size: 20rem;
}
.angle-readout {
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: var(--text-body, 1rem);
    min-inline-size: 5ch;
    text-align: end;
}

/* ── Interpolation ── two fields side by side wherever both fit, each no
   wider than its values need. */
.interp-host {
    container: interp / inline-size;
}
.interp-band {
    grid-template-columns: minmax(0, 1fr);
}
@container interp (min-width: 18rem) {
    .interp-band {
        grid-template-columns: repeat(2, minmax(0, 14rem));
    }
}

/* The copy seat in the code well's bottom inline-end corner; the well's text
   keeps clear of it (GradientCodeEditor pads its end for the seat). */
.gradient-css__copy {
    position: absolute;
    inset-block-end: 0.25rem;
    inset-inline-end: 0.25rem;
}
</style>
