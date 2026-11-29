<template>
    <!-- c60s (FIFTY-THIRD N): "more actual code snippets therein". Runnable
         value.js and CSS for the colour on the page; each `// →` line is what
         the call above it returns (space-code.ts, held to its own text by
         demo/test/about/c60s-space-pages.test.ts). The blocks take the settled
         colour, as the guide does: a drag re-highlights nothing. -->
    <section class="space-code" data-code :data-code-space="space" :aria-labelledby="headId">
        <h2 :id="headId" class="about-head font-display text-subheading">In code</h2>
        <div v-for="block in blocks" :key="block.id" class="code-block" :data-code-block="block.id">
            <!-- The copy action stands beside the sentence that names the
                 block, never over the code: a block wider than a phone
                 scrolls under a corner button, and its first line read
                 through the glyph. -->
            <div class="code-head">
                <p class="code-lead">{{ block.lead }}</p>
                <DockControl
                    compact
                    class="code-copy"
                    :aria-label="copied === block.id && status === 'success' ? 'Copied' : block.lang === 'css' ? 'Copy the CSS' : 'Copy the code'"
                    @click="copyBlock(block)"
                >
                    <Check v-if="copied === block.id && status === 'success'" class="w-4 h-4" aria-hidden="true" />
                    <Copy v-else class="w-4 h-4" aria-hidden="true" />
                </DockControl>
            </div>
            <div class="code-well">
                <FadingScroll axis="x" class="code-port" :aria-label="block.lang === 'css' ? 'CSS' : 'value.js code'">
                    <pre class="hljs code-pre"><code v-html="block.html"></code></pre>
                </FadingScroll>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
import { computed, inject, ref, shallowRef, useId, watch } from "vue";
import { Check, Copy } from "@lucide/vue";
import { DockControl } from "@mkbabb/glass-ui/dock";
import { FadingScroll } from "@mkbabb/glass-ui/fading-scroll";
import { useClipboard } from "@mkbabb/glass-ui/dom";
import type { AnyColor, HueInterpolationMethod } from "@mkbabb/value.js/color";
import hljs from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import css from "highlight.js/lib/languages/css";
import "../../styles/hljs.css";
import { COLOR_MODEL_KEY } from "../../color-session/keys";
import { useHeldWhileLive } from "../../color-session/useAtmosphereFrameCoalesce";
import type { DisplayColorSpace } from "../../color-session/color-model";
import { partnerFor, spaceBlocks, type Block, type Partner } from "./space-code";
import { inSpace } from "./useHeldOffScreen";

hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("css", css);

const props = defineProps<{
    space: DisplayColorSpace;
    color: AnyColor;
    label: string;
    partner: Partner["id"];
    hue: HueInterpolationMethod;
}>();

const headId = useId();

const live = inject(COLOR_MODEL_KEY, null)?.colourLive;
const source = computed(() => props.color);
const heldColor = live ? useHeldWhileLive(source, live) : source;
const held = computed(() => inSpace(heldColor.value, props.space));

// A new partner or hue path reaches the code a frame after the figure, so the
// press answers on the strip first and the highlighting runs in the next
// frame (same lines, so nothing below moves). A new space takes both at once.
const choice = shallowRef({ partner: props.partner, hue: props.hue });
let pending = 0;
watch(
    () => [props.partner, props.hue] as const,
    ([partner, hue]) => {
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(() => (choice.value = { partner, hue }));
    },
);
watch(
    () => props.space,
    () => {
        cancelAnimationFrame(pending);
        choice.value = { partner: props.partner, hue: props.hue };
    },
    { flush: "sync" },
);

/** The blocks, highlighted once per change (not once per render). */
const blocks = computed(() =>
    spaceBlocks(props.space, held.value, props.label, partnerFor(choice.value.partner, held.value), choice.value.hue).map(
        (block) => ({ ...block, html: highlight(block) }),
    ),
);

function highlight(block: Block): string {
    try {
        return hljs.highlight(block.code, { language: block.lang }).value;
    } catch {
        return block.code.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
    }
}

const { status, copy } = useClipboard({ resetMs: 1400 });
const copied = ref<Block["id"] | null>(null);
function copyBlock(block: Block) {
    copied.value = block.id;
    void copy(block.code);
}
</script>

<style scoped>
.space-code {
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
.code-block {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--phi-0);
    min-inline-size: 0;
}
.code-head {
    display: flex;
    align-items: center;
    gap: var(--phi-1);
    min-inline-size: 0;
}
.code-lead {
    flex: 1 1 auto;
    min-inline-size: 0;
    margin: 0;
    font-family: var(--font-text);
    font-size: max(1rem, var(--type-small));
    max-inline-size: 66ch;
}
.code-copy {
    flex: none;
    margin-inline-start: auto;
}
/* The code sits on the code paper its inks are certified on (`--code-ground`,
   hljs.css), as the Gradient pane's does. */
.code-well {
    min-inline-size: 0;
    border-radius: var(--radius-panel, 0.75rem);
    background: var(--code-ground);
}
.code-port {
    display: block;
    border-radius: inherit;
}
.code-pre {
    margin: 0;
    padding: var(--phi-1) var(--phi-2);
    background: transparent;
    font-family: var(--font-mono);
    font-size: max(0.875rem, var(--type-small));
    line-height: 1.6;
    white-space: pre;
    inline-size: max-content;
    min-inline-size: 100%;
    box-sizing: border-box;
}
</style>
