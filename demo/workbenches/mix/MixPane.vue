<script setup lang="ts">
import { inject, computed, useTemplateRef } from "vue";
import PaneShell from "../../shell/PaneShell.vue";
import MixSourceSelector from "./MixSourceSelector.vue";
import MixConfigBar from "./MixConfigBar.vue";
import MixResultDisplay from "./MixResultDisplay.vue";
import MixAnimationCanvas from "./MixAnimationCanvas/MixAnimationCanvas.vue";
import { useMixingState } from "./composables/useMixingState";
import {
    cssColorCodec,
    enumCodec,
    hueMethodCodec,
    interpolationSpaceCodec,
    listCodec,
    useUrlState,
} from "../../shell/urlState";
import { LIBRARY_PORT_KEY } from "../../palettes";
import { CSS_COLOR_KEY } from "../../color-session/keys";
import type { MixSceneTarget } from "../../color-session/keys";
import { writeClipboard } from "@mkbabb/glass-ui/dom";
import type { PaletteColor } from "../../palettes";
import { useReducedFade } from "../../shell/reducedFade";

const cssColorOpaque = inject(CSS_COLOR_KEY)!;
const paint = useTemplateRef<InstanceType<typeof MixAnimationCanvas>>("paint");
// Under reduced motion the result plate fades in and out (never a cut).
const { fadeHooks } = useReducedFade();
const pm = inject(LIBRARY_PORT_KEY)!;

const {
    mode,
    selectedColors,
    selectedPalettes,
    colorSpace,
    hueMethod,
    leftoverStrategy,
    mixResult,
    animationPhase,
    canMix,
    addColor,
    removeColor,
    addPalette,
    removePalette,
    startMix,
    settleMix,
    reset,
    clearSelection,
} = useMixingState();

// The leftover rule applies only when the chosen palettes differ in size.
const sizeMismatch = computed(
    () =>
        mode.value === "palettes" &&
        new Set(selectedPalettes.value.map((p) => p.colors.length)).size > 1,
);
// What the verb still needs, said on it while it cannot act.
const mixNeeds = computed(() => {
    if (mode.value === "palettes") {
        return selectedPalettes.value.length === 0 ? "Pick two palettes" : "Pick one more palette";
    }
    return selectedColors.value.length === 0 ? "Add two colors" : "Add one more color";
});

// The address: the tab, the colours being mixed, and how they travel. Input
// palettes stay out (they are palette objects, not values a link can carry).
const mixColorsCss = computed({
    get: () => selectedColors.value.map((c) => c.css),
    set: (css: string[]) => {
        // A colour already in the row keeps its source; one from a link says so.
        const known = new Map(selectedColors.value.map((c) => [c.css, c]));
        selectedColors.value = css.map((c) => known.get(c) ?? { css: c, source: "link" });
    },
});
useUrlState(["mix"], [
    { key: "tab", state: mode, codec: enumCodec(["colors", "palettes"] as const), fallback: () => "colors" as const, history: "push" },
    { key: "mc", state: mixColorsCss, codec: listCodec(cssColorCodec), fallback: () => [], history: "push" },
    { key: "ms", state: colorSpace, codec: interpolationSpaceCodec, fallback: () => "oklab", history: "push" },
    { key: "mh", state: hueMethod, codec: hueMethodCodec, fallback: () => "shorter", history: "push" },
    {
        key: "ml",
        state: leftoverStrategy,
        codec: enumCodec(["discard", "distribute", "repeat"] as const),
        fallback: () => "discard" as const,
        history: "push",
    },
]);

// THE PRESS ANSWERS FIRST (judge B1; STUDY 2.11, a press answered within
// 100 ms on the throttled phone). The result plate's entrance restyles the
// whole pane (a node joining it makes the engine match the shell's :has()
// rules over all of it) and mounts the plate: 70 to 90 ms at 4x CPU, before
// which no frame could show. So the press begins the paint on the chips (each
// chip's paint swells, drawn on the press's own frame), and the mix lands at
// the start of the frame after it. (A task queued after the press's frame ran
// two and three frames late under the engine's own scheduling; the next
// frame's callback is the earliest moment that frame is sure to have shown.)
function onMix() {
    if (!canMix.value) return;
    if (paint.value?.anticipate()) requestAnimationFrame(() => requestAnimationFrame(startMix));
    else startMix();
}

function onSave() {
    if (!mixResult.value) return;

    if (mixResult.value.type === "color" && mixResult.value.css) {
        const colors: PaletteColor[] = [{ css: mixResult.value.css, position: 0 }];
        pm.createPalette("Mixed Color", colors);
    } else if (mixResult.value.type === "palette" && mixResult.value.colors) {
        pm.createPalette("Mixed Palette", mixResult.value.colors);
    }
}

async function copyResult() {
    if (!mixResult.value) return;
    const text = mixResult.value.type === "color"
        ? mixResult.value.css ?? ""
        : mixResult.value.colors?.map((c) => c.css).join(", ") ?? "";
    await writeClipboard(text);
}

// X-W6 · X.W6.j (the Mix canary) — the pane's scene contract is X-W4's typed
// `MixSceneTarget`, checked here (`satisfies`) rather than discovered by the
// router's member probe at mount time: a renamed command is a compile error in
// this file, never a dock seat that reads `unavailable` at runtime.
defineExpose({ clearSelection, startMix, copyResult } satisfies MixSceneTarget);
</script>

<template>
    <PaneShell title="Mix" follow>
        <!-- X.W12U.h · A2-VA-L3-5: the Mix companion follows the picker's row
             (shell.css row contract) and scrolls inside its own card.
             A2-VA-L1-1: the one pane shell.
             X-DS pass 8 (V3C-01/V3C-04): SEATED. The header sits above the
             port (no rest veil), and the mixing controls with the page's one
             verb sit in the shell's footer seat, below the port: when the
             sources outgrow the row they scroll, and Mix never does. -->
        <!-- The mix as paint (FIFTY-THIRD L): the chips' paints pour into
             the result plate's well, fold into each other and settle into
             the result. Its rAF timeline is the ONE clock; @settled is the
             phase machine's only forward edge. A plate-level overlay,
             outside the scroll owner. -->
        <template #overlay>
            <MixAnimationCanvas
                ref="paint"
                :phase="animationPhase"
                :result="mixResult"
                @settled="settleMix"
            />
        </template>

                <!-- Source selection -->
                <MixSourceSelector
                    :mode="mode"
                    :selected-colors="selectedColors"
                    :selected-palettes="selectedPalettes"
                    :css-color-opaque="cssColorOpaque"
                    @update:mode="(v) => mode = v"
                    @add-color="addColor"
                    @remove-color="removeColor"
                    @add-palette="addPalette"
                    @remove-palette="removePalette"
                />

                <!-- Result plate — mounts GHOSTED the moment the mix starts
                     (the announced destination the convergence lands on);
                     inks in on the canvas clock's settle. No spinner row:
                     the animation IS the progress (Q10). -->
                <Transition name="vj-morph" mode="out-in" v-bind="fadeHooks">
                    <MixResultDisplay
                        v-if="mixResult"
                        :result="mixResult"
                        :ghost="animationPhase === 'mixing'"
                        @save="onSave"
                        @reset="reset"
                    />
                </Transition>
        <template #footer>
            <!-- Mixing controls. T.W6 · W6-4 (T-17): the operand colors
                 feed the Space/Hue preview ramps (colors mode only —
                 palettes mode passes [] so the rows carry no chip:
                 honest restraint, the column-wise palette mix has no
                 single ramp to preview). The seat carries the body's gutter
                 and the config pane's footer hairline (one footer grammar). -->
            <div class="flex-none px-4 sm:px-6 pt-3 pb-4 border-t border-seam">
                <MixConfigBar
                    v-model:color-space="colorSpace"
                    v-model:hue-method="hueMethod"
                    v-model:leftover-strategy="leftoverStrategy"
                    :show-leftover-strategy="sizeMismatch"
                    :can-mix="canMix"
                    :mix-needs="mixNeeds"
                    :operand-colors="mode === 'colors' ? selectedColors.map((sc) => sc.css) : []"
                    @mix="onMix"
                    @intent="paint?.warm()"
                />
            </div>
        </template>
    </PaneShell>
</template>
