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
// each frame moves it on by that frame's length, two 60 Hz frames at most. The
// frames after the press carry the plate's first style, layout and paint and
// the pour's first frames (60 to 150 ms each at 4x CPU or under load), and a
// clock that counted them would land the seat open in one frame.
//
// AT THE SETTLE the frame that draws the inked content is the heaviest of the
// narration's end (at 4x CPU 60 ms), and the paint covers the dot while it
// inks: the seat holds through that frame and grows on the next.
const PRESS_FRAME_MS = 1000 / 60;
const SEAT_MS = 240;
const seat = useTemplateRef<HTMLElement>("seat");
const plate = useTemplateRef<HTMLElement>("plate");
const motion = usePreferredReducedMotion();
const still = () => motion.value === "reduce" || typeof HTMLElement.prototype.animate !== "function";
const hold = shallowRef<Record<string, string> | undefined>();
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
            { blockSize: `${inner.offsetHeight}px`, marginBlockStart: "0px" },
        ],
        { duration: SEAT_MS, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    );
    if (firstFrame > 0) {
        // Stepped a frame at a time (made in a frame's callbacks, its next
        // callback is the frame after the one that drew the first step).
        run.pause();
        run.currentTime = firstFrame;
        let last = -1;
        const step = (now: number) => {
            if (run.playState !== "paused") return;
            const t = Number(run.currentTime) + (last < 0 ? firstFrame : Math.min(now - last, 2 * firstFrame));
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
    if (!el || !ghost || still()) return;
    // The column's gap above the seat (it is the column's last child).
    const gap = el.previousElementSibling && el.parentElement ? parseFloat(getComputedStyle(el.parentElement).rowGap) || 0 : 0;
    tween(0, gap, PRESS_FRAME_MS);
});
let heightBefore = 0;
watch(
    () => ghost,
    () => {
        heightBefore = seat.value?.offsetHeight ?? 0;
    },
    { flush: "pre" },
);
watch(
    () => ghost,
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
        :class="{ 'mix-plate--ghost': ghost }"
    >
        <!-- X.W12.u2 (UIA-V-137): every Mix section head (Selected · From palettes · Result) speaks ONE voice; X-DS pass 1 (V1C-04) makes it the app's Fraunces section head. -->
        <h3 class="font-display text-subheading">Result</h3>

        <!-- X·§0ht (d): the swap has no leave beat (scoped style below), so
             the content mounts in the settle's own patch. Out-in, it waited
             for the well's leave: two frames and a transition, 2.2 s at
             550 ms frames, the CI-only mix.spec RED. -->
        <Transition name="vj-morph">
            <!-- The awaiting well: the convergence target, announced before
                 the drops arrive. Same seed as the landed dot — one shape. -->
            <div v-if="ghost" key="well" class="flex items-center gap-3">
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

            <div v-else key="content" class="mix-plate__inked flex flex-col gap-3">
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
</template>

<style scoped>
/* X·§0ht (d) — THE WELL HAS NO LEAVE BEAT. The canvas pool dissolves over it
 * (the paint's epilogue), so the leaving well leaves the plate at once and the
 * inked content morphs in in its place: the plate never holds both. */
.mix-plate > .vj-morph-leave-active {
    display: none;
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
