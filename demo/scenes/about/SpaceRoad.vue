<template>
    <!-- c60s (FIFTY-THIRD N): "more math focused ... didactic". The library's
         own road from this space to XYZ D65 and on to the screen, one step a
         row: the step rendered, then the colour's numbers where it lands.
         The formulas are fixed per space; only the numbers follow the picker,
         as plain text, so a drag re-typesets nothing. Each stage's name is a
         node of the conversion path (`data-o18="graph-node"`, read, not
         operated: the census measures its ink on the well).
         Repair: the section mounts once the KaTeX engine is in (AboutPane), so
         every formula typesets in the row's first frame and no row grows
         after it shows; no row reserves a height. -->
    <section ref="root" class="space-road" data-road :data-road-space="space" :aria-labelledby="headId">
        <h2 :id="headId" class="about-head font-display text-subheading">Step by step</h2>
        <ol class="road-list" role="list">
            <li class="road-row">
                <div class="road-stage">
                    <span class="road-node" data-o18="graph-node">
                        <span class="road-dot" :style="{ backgroundColor: shownCss }" aria-hidden="true" />
                        <bdi>{{ label }}</bdi>
                    </span>
                    <dl class="road-values">
                        <div v-for="(name, j) in walk.start.labels" :key="name" class="road-value">
                            <dt>{{ name }}</dt>
                            <dd><StageNumber :text="startValue(j)" /></dd>
                        </div>
                    </dl>
                </div>
            </li>
            <li v-for="(stage, i) in walk.road" :key="`road-${i}`" class="road-row">
                <Katex :expression="stage.tex!" />
                <div class="road-stage">
                    <span class="road-node" data-o18="graph-node"><bdi>{{ stage.to }}</bdi></span>
                    <dl class="road-values">
                        <div v-for="(name, j) in stage.labels" :key="name" class="road-value">
                            <dt>{{ name }}</dt>
                            <dd><StageNumber :text="formatStageNumber(stage.values[j]!, stage.digits[j]!)" /></dd>
                        </div>
                    </dl>
                </div>
            </li>
        </ol>
        <template v-if="walk.screen.length">
            <h3 class="about-subhead font-display">On to the screen</h3>
            <ol class="road-list" role="list">
                <li v-for="(stage, i) in walk.screen" :key="`screen-${i}`" class="road-row">
                    <Katex :expression="stage.tex!" />
                    <div class="road-stage">
                        <span class="road-node" data-o18="graph-node">
                            <span
                                v-if="i === walk.screen.length - 1"
                                class="road-dot"
                                :style="{ backgroundColor: `rgb(${stage.values.join(' ')})` }"
                                aria-hidden="true"
                            />
                            <bdi>{{ stage.to }}</bdi>
                        </span>
                        <dl class="road-values">
                            <div v-for="(name, j) in stage.labels" :key="name" class="road-value">
                                <dt>{{ name }}</dt>
                                <dd><StageNumber :text="formatStageNumber(stage.values[j]!, stage.digits[j]!)" /></dd>
                            </div>
                        </dl>
                    </div>
                </li>
            </ol>
        </template>
        <p v-if="walk.outsideSrgb" class="road-note" data-road-outside>
            This color is outside sRGB, so linear light leaves 0 to 1 and the screen's bytes are clipped.
        </p>
    </section>
</template>

<script setup lang="ts">
import { computed, useId, useTemplateRef, type FunctionalComponent } from "vue";
import type { AnyColor } from "@mkbabb/value.js/color";
import { Katex } from "./katex";
import type { DisplayColorSpace } from "../../color-session/color-model";
import { formatStageNumber, walkRoad } from "./space-road";
import { inSpace, useHeldOffScreen } from "./useHeldOffScreen";

const props = defineProps<{
    space: DisplayColorSpace;
    /** The color held in `space` (Hex reads RGB's channels). */
    color: AnyColor;
    label: string;
    cssColor: string;
}>();

/**
 * A stage's number as a bare text node, rewritten in place (`nodeValue`) as
 * the colour moves. Written as an element's only text, Vue replaces the node
 * on every change (`textContent`), and each replacement rebuilt its line and
 * re-ran the page's `:has()` rules up every ancestor, about 25 times a frame.
 */
const StageNumber: FunctionalComponent<{ text: string }> = (p) => p.text;

const headId = useId();
const root = useTemplateRef<HTMLElement>("root");

// The road follows the picker where it is seen; out of sight it holds
// through a drag and takes the settled color when the drag ends.
const { shown } = useHeldOffScreen(
    computed(() => ({ color: props.color, css: props.cssColor })),
    root,
    () => props.space,
);
const shownCss = computed(() => shown.value.css);
const color = computed(() => inSpace(shown.value.color, props.space));
const walk = computed(() => walkRoad(props.space, color.value));

/** The start reads the channel as held: a missing hue says so. */
function startValue(index: number): string {
    const raw = color.value.channels[index];
    if (raw === "none") return "none";
    return formatStageNumber(walk.value.start.values[index]!, walk.value.start.digits[index]!);
}
</script>

<style scoped>
.space-road {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--phi-1);
}
/* The headings and channel letters speak the app's one resting-plate accent,
   the root token (`--accent-live`), which holds through a drag as the guide's
   inks do. Written on the section, a live accent re-styled every span of
   every formula under it on every frame of a drag. */
.about-head {
    color: var(--accent-live, inherit);
    margin: 0 0 var(--phi-1);
    font-weight: var(--type-weight-display);
}
.about-subhead {
    margin: var(--phi-2) 0 0;
    font-size: var(--type-body);
    font-weight: var(--type-weight-display);
}
.road-list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--phi-1);
    margin: 0;
    padding: 0;
    list-style: none;
}
.road-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--phi-0);
    min-inline-size: 0;
}
/* A display formula is its own scroll row (glass FadingScroll, Katex.vue). */
.road-row :deep(.katex-row) {
    display: block;
    box-sizing: border-box;
    padding-block: var(--phi-0);
}
.road-stage {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--phi-0) var(--phi-2);
    min-inline-size: 0;
}
/* The stage's name: a node of the path on the well, in the plate's ink. */
.road-node {
    display: inline-flex;
    align-items: center;
    gap: 0.5ch;
    padding: 0.125rem 0.625rem;
    border-radius: var(--radius-panel, 0.75rem);
    background: var(--well-bg);
    font-family: var(--font-text);
    font-size: max(0.875rem, var(--type-small));
}
.road-dot {
    inline-size: 0.75em;
    block-size: 0.75em;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--foreground) 22%, transparent);
}
.road-values {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--phi-2);
    margin: 0;
    font-family: var(--font-mono);
    font-size: max(0.875rem, var(--type-small));
    font-variant-numeric: tabular-nums;
}
.road-value {
    display: inline-flex;
    gap: 0.5ch;
}
/* The channel letters speak the plate's accent, as the label's channel
   names do; the numbers stay in the body ink. */
.road-value dt {
    color: var(--accent-live, var(--ink-muted, var(--muted-foreground)));
}
.road-value dd {
    margin: 0;
}
.road-note {
    margin: var(--phi-1) 0 0;
    font-size: max(0.875rem, var(--type-small));
    color: var(--ink-muted, var(--muted-foreground));
}
</style>
