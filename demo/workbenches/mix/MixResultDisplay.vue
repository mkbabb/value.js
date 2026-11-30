<script setup lang="ts">
import { Copy, Check, Save, RotateCcw } from "@lucide/vue";
import { DockControl, DockSeparator } from "@mkbabb/glass-ui/dock";
import { computed, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { usePreferredReducedMotion } from "@vueuse/core";
import { useClipboard } from "@mkbabb/glass-ui/dom";
import { WatercolorDot } from "../../shared/ui/watercolor-dot";
import { CompactPalette, stopsToGradient } from "../../shared/ui/color-chips";
import type { MixResult } from "./composables/useMixingState";
import { formatCssCaption } from "../../color-session/format-color";
import { useReducedFade } from "../../shell/reducedFade";

/**
 * The result plate — the DESTINATION of the mix convergence (S.W3-6 / Q10).
 *
 * While the drops are in flight (`ghost`) the plate stands as the announced
 * destination: the specimen-plate grammar at reduced presence, holding the
 * awaiting well — a seeded WatercolorDot GHOST (`[data-mix-target]`, the
 * anchor the canvas convergence lands on). On settle the ghost flips live and
 * the SAME seed fills in: the silhouette the pigment poured into is the
 * silhouette the result wears. The swap rides `vj-morph` (one surface, new
 * content — the family law): the content enters on it at the settle, and the
 * well, under the dissolving pool, has no leave beat (X·§0ht (d)).
 *
 * A RE-MIX (judge N2): the shown result hands over to the awaiting well in its
 * own place (the morph family's hand-over: the inked content to half strength
 * and gone, then the well from half strength), never cut out in one frame and
 * never two faces at once. Under reduced motion nothing pours and no well is
 * awaited: each mix's result hands over to the next in place (its opacity
 * alone), so a second press never blinks the plate.
 */
const { result, ghost = false } = defineProps<{
    result: MixResult;
    ghost?: boolean;
}>();

const emit = defineEmits<{
    save: [];
    reset: [];
}>();

// Glass 7: scope-owned confirmation state replaces the hand-rolled copy+timer.
const { status, copy } = useClipboard({ resetMs: 1500 });
const copied = computed(() => status.value === "success");

// The well wears the pigment that is about to land: the result color, or the
// palette's first swatch (the pool lands on slot 0 — spatially true).
const wellColor = computed(() =>
    result.type === "color"
        ? result.css ?? "var(--muted-foreground)"
        : result.colors?.[0]?.css ?? "var(--muted-foreground)",
);

// The plate grows into its height on a tween (FIFTY-THIRD L; nothing changes
// instantly): at the press it opens from nothing as the paint begins to pour,
// and at the settle it grows from the awaiting well (one dot tall) to the
// inked plate (the caption and actions), so the controls under it slide
// rather than jump. Under reduced motion nothing pours and nothing travels:
// the plate arrives whole and fades in (MixPane).
//
// The tween runs on the SEAT, a box with no padding around the plate (judge
// B1): the plate's own 16 px padding held an animated `height: 0` at 32 px
// under border-box, and the column's gap added 16 more, so the press opened
// it 48 px in one frame. From a true zero the seat also takes back the gap
// above it (a negative margin that tweens to none).
//
// AT THE PRESS the press's own frame shows the chips' paint beginning to swell
// (MixPane), and the plate mounts at the start of the next frame (judge B1, the
// re-judge: a press answered within 100 ms; nothing waits). The tween is made
// as the seat mounts, and its first frame draws it one 60 Hz frame in: the
// seat a few px open and the controls under it beginning to slide. From there
// each frame moves it on by that frame's own length (8 ms on a 120 Hz screen),
// two 60 Hz frames at most. The frames after the press carry the plate's first
// style, layout and paint and the pour's first frames (60 to 150 ms each at 4x
// CPU or under load), and a clock that counted them would land the seat open
// in one frame.
//
// AT THE SETTLE the frame that draws the inked content is the heaviest of the
// narration's end (at 4x CPU 60 ms), and the paint covers the dot while it
// inks: the seat holds through that frame and grows on the next.
//
// While the seat holds a height the plate fills it, so on a re-mix the plate's
// own ground slides up with the seat (the leaving content fades inside it)
// rather than shrinking in one frame; the tween's end is the plate's height by
// its content.
const PRESS_FRAME_MS = 1000 / 60;
const SEAT_MS = 240;
const seat = useTemplateRef<HTMLElement>("seat");
const plate = useTemplateRef<HTMLElement>("plate");
const motion = usePreferredReducedMotion();
const reduced = computed(() => motion.value === "reduce");
const still = () => reduced.value || typeof HTMLElement.prototype.animate !== "function";
const { handoverHooks } = useReducedFade();
// Under reduced motion nothing pours, so there is no well to await.
const ghosted = computed(() => ghost && !reduced.value);
// Each mix is a new face of the plate, handed over from the one before.
const face = shallowRef(0);
watch(
    () => result,
    () => face.value++,
);
const hold = shallowRef<Record<string, string> | undefined>();
/** The plate's height by its content (a plate filling a held seat may stand taller). */
function contentHeight(el: HTMLElement): number {
    const last = el.lastElementChild as HTMLElement | null;
    if (!last) return el.offsetHeight;
    const style = getComputedStyle(el);
    return el.clientTop + last.offsetTop + last.offsetHeight + parseFloat(style.paddingBlockEnd) + parseFloat(style.borderBlockEndWidth);
}
function tween(from: number, gap: number, firstFrame: number) {
    const el = seat.value;
    const inner = plate.value;
    if (!el || !inner) {
        hold.value = undefined;
        return;
    }
    const run = el.animate(
        [
            { blockSize: `${from}px`, marginBlockStart: `${-gap}px` },
            { blockSize: `${contentHeight(inner)}px`, marginBlockStart: "0px" },
        ],
        { duration: SEAT_MS, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    );
    if (firstFrame > 0) {
        // Stepped a frame at a time from the frame that made it (made in a
        // frame's callbacks, the timeline reads that frame's time, and its
        // next callback is the frame after the one that drew the first step).
        run.pause();
        run.currentTime = firstFrame;
        let last = Number(document.timeline?.currentTime ?? performance.now());
        const step = (now: number) => {
            if (run.playState !== "paused") return;
            const t = Number(run.currentTime) + Math.min(Math.max(0, now - last), 2 * PRESS_FRAME_MS);
            last = now;
            if (t >= SEAT_MS) {
                run.finish();
                return;
            }
            run.currentTime = t;
            requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }
    const clipping = { overflow: "clip" };
    hold.value = clipping;
    const done = () => {
        if (hold.value === clipping) hold.value = undefined;
    };
    run.finished.then(done, done);
}
onMounted(() => {
    const el = seat.value;
    if (!el || !ghosted.value || still()) return;
    // The column's gap above the seat (it is the column's last child).
    const gap = el.previousElementSibling && el.parentElement ? parseFloat(getComputedStyle(el.parentElement).rowGap) || 0 : 0;
    tween(0, gap, PRESS_FRAME_MS);
});
let heightBefore = 0;
watch(
    ghosted,
    () => {
        heightBefore = seat.value?.offsetHeight ?? 0;
    },
    { flush: "pre" },
);
watch(
    ghosted,
    () => {
        if (!seat.value || !heightBefore || still()) return;
        const from = heightBefore;
        hold.value = { blockSize: `${from}px`, overflow: "clip" };
        requestAnimationFrame(() => requestAnimationFrame(() => tween(from, 0, 0)));
    },
    { flush: "post" },
);

async function onCopy() {
    const text = result.type === "color"
        ? result.css ?? ""
        : result.colors?.map((c) => c.css).join(", ") ?? "";
    await copy(text);
}
</script>

<template>
    <!-- T.W3-1 (D1 rung-2 WELL): an in-plate fixture — the floating-rung
         glass (heavier than its host, the RC-2 inversion) drops to the
         opaque well tone-step. -->
    <div ref="seat" class="mix-plate-seat" :style="hold">
    <div
        ref="plate"
        class="mix-plate flex flex-col gap-3 p-4 rounded-xl bg-well"
        :class="{ 'mix-plate--ghost': ghosted }"
    >
        <!-- X.W12.u2 (UIA-V-137): every Mix section head (Selected · From palettes · Result) speaks ONE voice; X-DS pass 1 (V1C-04) makes it the app's Fraunces section head. -->
        <h3 class="font-display text-subheading">Result</h3>

        <!-- X·§0ht (d): the well has no leave beat (scoped style below), so
             the content mounts in the settle's own patch. Out-in, it waited
             for the well's leave: two frames and a transition, 2.2 s at
             550 ms frames, the CI-only mix.spec RED. The two faces share one
             cell, so a face that hands over leaves where it stood. -->
        <div class="mix-plate__face">
        <Transition name="vj-morph" v-bind="handoverHooks">
            <!-- The awaiting well: the convergence target, announced before
                 the drops arrive. Same seed as the landed dot — one shape. -->
            <div v-if="ghosted" key="well" class="mix-plate__well flex items-center gap-3">
                <!-- X.W12.u2: glass 7.0.0's WatercolorDot forwards only
                     class/style, so `data-mix-target` rides a host span the
                     dot fills: the paint's pool (useMixingAnimation) lands
                     on it. -->
                <span
                    data-mix-target
                    class="inline-flex shrink-0"
                    :class="result.type === 'color' ? 'mix-result__dot' : 'w-10 h-10'"
                    aria-hidden="true"
                >
                    <WatercolorDot
                        :color="wellColor"
                        variant="ghost"
                        seed="mix-result"
                        class="w-full h-full"
                    />
                </span>
            </div>

            <div v-else :key="`content-${face}`" class="mix-plate__inked flex flex-col gap-3">
                <!-- Single color result -->
                <div v-if="result.type === 'color' && result.css" class="flex items-center gap-3">
                    <!-- The inked dot is where the paint lands too: the pool
                         follows it if the plate moves while the paint lifts. -->
                    <span data-mix-target class="inline-flex shrink-0 mix-result__dot" aria-hidden="true">
                        <WatercolorDot
                            :color="result.css"
                            class="w-full h-full"
                            seed="mix-result"
                        />
                    </span>
                    <span class="text-mono-small text-foreground select-all break-all">
                        {{ formatCssCaption(result.css) }}
                    </span>
                </div>

                <!-- Palette result -->
                <template v-if="result.type === 'palette' && result.colors">
                    <!-- V-D3 · BC-PCS-10: the result's swatches are the ONE
                         compact render — one row, as many 40 px dots as the
                         plate holds, then `+k` (the retired row wrapped
                         without bound). The strip below paints every colour. -->
                    <CompactPalette
                        class="mix-result__swatches"
                        :colors="result.colors.map((c) => c.css)"
                        transition="vj-enter"
                    >
                        <template #swatch="{ color, index }">
                            <span class="inline-flex w-full h-full" :title="formatCssCaption(color)">
                                <WatercolorDot
                                    :color="color"
                                    class="w-full h-full"
                                    :seed="index === 0 ? 'mix-result' : `mix-result-${index}`"
                                />
                            </span>
                        </template>
                    </CompactPalette>
                    <!-- Gradient preview (decorative) -->
                    <!-- W5-a11y: gradient strip is decorative -->
                    <div
                        class="h-4 rounded-full overflow-hidden"
                        :style="{
                            background: stopsToGradient(result.colors.map((c) => c.css)) ?? undefined,
                        }"
                        aria-hidden="true"
                        role="presentation"
                    />
                </template>

                <!-- Actions -->
                <div class="flex items-center gap-1">
                    <DockControl
                        compact
                        :title="copied ? 'Copied!' : 'Copy color'"
                        @click="onCopy"
                    >
                        <component :is="copied ? Check : Copy" class="w-5 h-5" />
                    </DockControl>
                    <DockControl
                        compact
                        title="Save to palettes"
                        @click="emit('save')"
                    >
                        <Save class="w-5 h-5" />
                    </DockControl>
                    <DockSeparator />
                    <DockControl
                        compact
                        title="Reset"
                        @click="emit('reset')"
                    >
                        <RotateCcw class="w-5 h-5" />
                    </DockControl>
                </div>
            </div>
        </Transition>
        </div>
    </div>
    </div>
</template>

<style scoped>
/* The plate fills its seat while the seat holds a height (a re-mix's slide),
 * and its two faces, the well and the inked content, share one cell. */
.mix-plate-seat {
    display: flex;
    flex-direction: column;
}
.mix-plate {
    position: relative;
    flex: 1 0 auto;
}
.mix-plate__face {
    position: relative;
    display: grid;
}
.mix-plate__face > * {
    grid-area: 1 / 1;
}
/* X·§0ht (d) — THE WELL HAS NO LEAVE BEAT. The canvas pool dissolves over it
 * (the paint's epilogue), so the leaving well leaves the plate at once and the
 * inked content morphs in in its place: the plate never holds both. */
.mix-plate__well.vj-morph-leave-active {
    display: none;
}
/* A RE-MIX (judge N2): the shown result hands over to the awaiting well where
 * it stands, by the morph family's hand-over (animations.css), opacity alone:
 * the content to half strength and gone in `--duration-instant`, the well from
 * half strength in the next. It leaves the cell's flow, so the plate's height
 * is the well's at once and the seat slides there (the plate's ground with
 * it). Under reduced motion `handoverHooks` play the same clock. */
.mix-plate__well {
    --vj-morph-y: 0px;
    --vj-morph-scale: 1;
}
.mix-plate__inked.vj-morph-leave-active {
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
    transition: none;
    animation: vj-handover-out var(--duration-instant) linear forwards;
}
.mix-plate__well.vj-morph-enter-active {
    transition: none;
    animation: vj-handover-in calc(2 * var(--duration-instant)) linear both;
}
/* Once the paint covers the well (useMixingAnimation marks it), its dashed rim
 * and faint fill go under the pool, so the pool never lands beside an outline
 * (judge B3). */
[data-mix-target] > * {
    transition: opacity var(--duration-instant) var(--ease-standard);
}
[data-mix-target][data-pooled] > * {
    opacity: 0;
}
/* The destination at reduced presence while the drops are in flight; full
 * presence as the pool dissolves into the inked plate. */
.mix-plate {
    transition: opacity var(--duration-fast) var(--ease-standard);
}
.mix-plate--ghost {
    opacity: 0.55;
}
/* The inked content comes in where it stands, by its fade alone: the paint's
 * pool has contracted onto the dot's own place and lifts off it, so a morph's
 * rise and scale would show the dot sliding out from under the paint. */
.mix-plate__inked {
    --vj-morph-y: 0px;
    --vj-morph-scale: 1;
}
/* The mixed colour's dot: the pool settles into it (FIFTY-THIRD L), so it is
 * large enough for the landing to read. */
.mix-result__dot {
    inline-size: 4.5rem;
    block-size: 4.5rem;
}
/* The result's seats: 40 px dots on the 8 px row gap the wrap used. */
.mix-result__swatches {
    --compact-size: 2.5rem;
    --compact-step: 3rem;
}
</style>
