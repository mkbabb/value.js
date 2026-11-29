<template>
    <!-- R.W4 Lane A / A2 (U20): glass shimmer bones, not opaque pulse blocks. -->
    <div v-if="isLoading" class="flex items-center space-x-4 h-full">
        <Skeleton class="h-12 w-12 rounded-full" />
        <div class="space-y-2">
            <Skeleton class="h-4 w-full" />
            <Skeleton class="h-4 w-full" />
        </div>
    </div>

    <!-- The docs BODY reads in the body voice (three-voice law, R.W3 Lane A /
         A1 — the former blanket `font-display` would flip whole documents to
         Fraunces once the font root resolves a real face; headings opt into
         the display voice in the scoped styles below). -->
    <!-- o1111 dragperf: the guide holds its inks while a drag drives the
         colour and takes the settled ones on release (see the script). -->
    <div
        v-else-if="currentDoc"
        ref="wrapper"
        class="markdown-wrapper"
        :data-sized="sized || undefined"
        :style="mdColorVars"
    >
        <component :is="markdownContent" />
    </div>

    <div v-else>
        <Alert>
            <!-- T.W4-6 (T-15/F7 census): an error HEADLINE is a title surface —
                 it joins the EmptyState error-statement register verbatim
                 (`font-display text-heading`, S.W5-5), retiring the stock
                 `text-4xl` body-voice one-off (the F7 root-cause class:
                 a size utility silently carrying the wrong family). -->
            <AlertTitle class="font-display text-heading">Oh snap...</AlertTitle>
            <AlertDescription>
                We couldn't find the documentation for the selected color space.
            </AlertDescription>
        </Alert>
    </div>
</template>

<script setup lang="ts">
import { Alert, AlertDescription, AlertTitle } from "@mkbabb/glass-ui";
import { Skeleton } from "@mkbabb/glass-ui";
import "../../../styles/foundation.css";
import "../../../styles/utils.css";
// X.W11.p2 — the code-plate ink rides its consumer (foundation.css no longer imports it).
import "../../../styles/hljs.css";
import { computed, inject, onMounted, ref, useTemplateRef } from "vue";
import { useResizeObserver } from "@vueuse/core";
import { loadKatex } from "../katex/engine";
import { COLOR_MODEL_KEY } from "../../../color-session/keys";
import { useHeldWhileLive } from "../../../color-session/useAtmosphereFrameCoalesce";
import type { DocModule } from "./types";
import { loadDoc, loadedDoc } from "./loaded";
import { useMarkdownColors } from "./composables/useMarkdownColors";

const { module, cssColor } = defineProps<{
    module: DocModule;
    cssColor?: string;
}>();

// o1111 dragperf: THE GUIDE HOLDS ITS INKS THROUGH A DRAG. Its sections are
// `content-visibility: auto`, and Chromium rebuilds the layout boxes of a
// skipped section whenever an inherited value above it changes. Restyled on
// every colour frame (the heading inks below plus the live accent readers'
// copies), the guide re-attached some sixty boxes and laid the whole document
// out again per frame, on- or off-screen (prod 907453615, desk spectrum drag:
// 1.3 ms of the 2.7 ms Layout per move; at 390 the guide sits below the fold
// and still paid). Like the root tokens it reads (`--primary`,
// `--accent-live`, which hold through a drag), the guide now takes the
// settled colour once the drag ends; headings, links and code chips change
// together, once, on release.
const colourLive = inject(COLOR_MODEL_KEY, null)?.colourLive;
const liveColor = computed(() => cssColor);
const heldColor = colourLive ? useHeldWhileLive(liveColor, colourLive) : liveColor;
const { mdColorVars } = useMarkdownColors(() => heldColor.value);

// A guide already loaded (About fetches the next one during a space change's
// out) mounts with its text; only one not yet in shows the skeleton first.
const currentDoc = ref<Awaited<ReturnType<DocModule>> | null>(loadedDoc(module) ?? null);
const isLoading = ref(currentDoc.value === null);

/**
 * c19: `ready` once the guide is laid out whole, its formulas typeset in
 * their faces (`data-sized`, below), or once its text has failed to load.
 * About holds the guide's length until then, so a page that is shorter for
 * a moment (a skeleton, formulas not yet typeset) never pulls the reader's
 * place.
 */
const emit = defineEmits<{ ready: [] }>();

const loadDocs = async () => {
    if (currentDoc.value) return;
    isLoading.value = true;
    try {
        currentDoc.value = await loadDoc(module);
        isLoading.value = false;
    } catch (error) {
        emit("ready");
        throw error;
    }
};

const markdownContent = computed(() => {
    if (!currentDoc.value) return null;
    return currentDoc.value.default;
});

onMounted(async () => {
    await loadDocs();
});

// THE GUIDE'S LENGTH HOLDS STILL WHILE IT IS READ. Its sections skip
// off-screen layout (`content-visibility: auto`), and a skipped section is
// laid out at its `contain-intrinsic-size`. A single estimate for every
// section (200 px, against 24 px paragraphs and 220 px formula rows) made the
// scroll length a guess that corrected itself section by section as the
// reader went down: 6486 px falling to 4001 px over thirteen wheel steps,
// the scrollbar and the text under the pointer jumping with it. Each section
// now carries `auto`, so the browser remembers the size it last laid it out
// at, and the guide is laid out WHOLE once, the first time it has a box, so
// every section has a remembered size before any is skipped. Only then does
// skipping begin (`data-sized`); the skipped sections hold their real sizes.
// The whole layout waits for the guide's formulas (typeset together once the
// KaTeX engine is in, which the guide asks for when the browser is idle,
// never on the boot path) and its faces (KaTeX's above all).
const wrapper = useTemplateRef<HTMLElement>("wrapper");
const sized = ref(false);
let sizing = false;
const idle = () =>
    new Promise<void>((resolve) => {
        if ("requestIdleCallback" in window) window.requestIdleCallback(() => resolve(), { timeout: 2000 });
        else setTimeout(resolve, 200);
    });
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
// The FORTIETH order, C-2 (nothing grows under the finger): the formulas'
// own faces are requested only once the formulas are typeset and laid out, so
// the font wait runs AFTER a frame of the typeset guide; before, the guide
// was remembered at the fallback faces and its formula rows grew from 24 to
// 41-71 px as they scrolled in.
useResizeObserver(wrapper, async (entries) => {
    if (sized.value || sizing || !(entries[0]?.contentRect.height ?? 0)) return;
    sizing = true;
    await idle();
    await loadKatex();
    await frame();
    await document.fonts.ready;
    // The sizes are remembered at a frame's resize-observation step;
    // skipping starts on the frame after the one that laid them out.
    await frame();
    await frame();
    sized.value = true;
    emit("ready");
});
</script>

<style scoped>
@reference "../../../styles/foundation.css";

/* ─────────────────────────────────────────────────────────────────────────
 * R.W4 Lane C / C1 (U4 · U5) — the φ ladder + the dead-reach cure.
 *
 * TWO things happened here. (1) THE CURE: the typography rules below were
 * silently DEAD for every element inside the compiled .md component — a
 * scoped selector suffixes its LAST compound with this component's
 * data-v attribute, and the md component's inner h2/p/ul elements never
 * carry it (only its ROOT .markdown-body div does, as a child-component
 * root). Every content rule now routes through `:deep()` — a legitimate
 * reach into CONTENT we compile ourselves, not a shadcn internal
 * (DESIGN.md §Idioms NOT used prohibits the latter). (2) THE LADDER:
 * sectional rhythm comes from one golden-ratio spacing ladder — margins,
 * divider padding, indents all read φ rungs, never ad-hoc steps. The
 * `--phi-*` rungs themselves live in `style.css :root` (S.W4-8 promotion —
 * they were private to this wrapper while AboutPane re-hardcoded the same
 * values as arbitrary literals; one ladder, both consumers now).
 * ───────────────────────────────────────────────────────────────────── */
/* O1109 · about-pane (owner 2026-11-09: the explanation pane "is too
 * large") — THE GUIDE READS ONE RUNG TIGHTER. The body keeps its 1rem face
 * and closes its leading from `leading-7` (1.75) to `leading-relaxed`
 * (1.625); the headings leave the stock 4xl-to-base steps (h2 at 30 px stood
 * level with the pane's own "Detailed Guide" title) for glass's type ladder,
 * one rung down: h1 title, h2 heading, h3 subheading, h4 and h5 body, h6
 * small. The rungs are read as SIZES (`--type-*`), never as the `text-*`
 * utilities, which also set the text family and would undo the headings'
 * display voice (`font-display`, the three-voice law). */
.markdown-body {
    @apply text-base leading-relaxed;
    @apply p-0 m-0;
    @apply max-w-full;
}

/* Skip layout/paint for off-screen sections (prose, code blocks), once each
 * has a remembered size (`data-sized`, the script above). The FORTIETH C-2:
 * lists and the blocks that hold a formula are never skipped. Measured on
 * production, they were the blocks that changed size as they entered (formula
 * rows 24 to 41, 70 and 71 px; list items 78 to 52, 104 and 182), moving the
 * text under the reader's finger; drawn always, they cannot. */
.markdown-wrapper[data-sized] :deep(.markdown-body) > *:not(:first-child):not(ul, ol, .katex-row):not(:has(.katex, .katex-row)) {
    content-visibility: auto;
}

.markdown-wrapper :deep(.markdown-body) {
    > *:not(:first-child) {
        contain-intrinsic-size: auto 200px;
        /* The containment `content-visibility: auto` brings, held from the
         * first layout, so the size each section is remembered at is the
         * size it is drawn at once skipping begins (a contained list keeps
         * its items' margins inside it: 194 px remembered, 200 px drawn). */
        contain: layout style paint;
    }

    /* Direct child headings — display rungs, Fraunces (three-voice law).
     * The φ rhythm: a heading binds TIGHTER to the content it introduces
     * (small margin-below) than to the section it closes (large margin-
     * above) — the U4 definition↔content gap, cured structurally. */
    > h1,
    > h2,
    > h3,
    > h4,
    > h5,
    > h6 {
        @apply font-display scroll-m-20;
        line-height: var(--type-leading-heading);
        /* Size carries the hierarchy; no heading is bold (restraint). */
        font-weight: var(--type-weight-display);
        margin-top: var(--phi-4);
        margin-bottom: var(--phi-2);
        font-optical-sizing: auto;
        transition: color var(--duration-slow) var(--ease-standard);
    }
    > h1:first-child,
    > h2:first-child,
    > h3:first-child,
    > h4:first-child,
    > h5:first-child,
    > h6:first-child {
        margin-top: 0;
    }

    > h3,
    > h4 {
        margin-top: var(--phi-3);
        margin-bottom: var(--phi-1);
    }

    > h5,
    > h6 {
        margin-top: var(--phi-2);
        margin-bottom: var(--phi-0);
    }

    /* Consecutive headings — collapse the second one's section-gap. */
    > h1 + h2, > h1 + h3, > h1 + h4, > h1 + h5, > h1 + h6,
    > h2 + h3, > h2 + h4, > h2 + h5, > h2 + h6,
    > h3 + h4, > h3 + h5, > h3 + h6,
    > h4 + h5, > h4 + h6,
    > h5 + h6 {
        margin-top: var(--phi-1);
    }

    > h1 {
        font-size: var(--type-title);
    }

    > h2 {
        font-size: var(--type-heading);
        color: var(--md-color-h2);
    }

    > h3 {
        font-size: var(--type-subheading);
        color: var(--md-color-h3);
    }

    > h4 {
        font-size: var(--type-body);
        color: var(--md-color-h3);
    }

    > h5 {
        font-size: var(--type-body);
    }

    > h6 {
        font-size: var(--type-small);
    }

    /* Direct child paragraphs */
    > p {
        @apply leading-relaxed;
        margin-bottom: var(--phi-2);
    }
}

.markdown-wrapper :deep(.markdown-body) {
    /* Links. X.W11.v1c (A1/A2, the 24×24 target floor at both pointer
       classes): a prose link's box was its glyph run (52×19 fine, 52.5×21.5
       coarse on `/`). Block padding on an INLINE box widens its hit area and
       its border box without moving the line (inline padding does not enter
       the line-height calculation), so the link reaches the floor in place:
       content ≥ 1em, plus (24px − 1em) above and below split evenly. */
    a {
        @apply text-primary hover:underline transition-colors duration-fast;
        padding-block: max(0px, calc((24px - 1em) / 2));
    }

    /* Lists — the φ indent + the list↔content rhythm (U5). */
    ul,
    ol {
        margin-bottom: var(--phi-2);
        padding-left: var(--phi-4);
    }

    ul {
        @apply list-disc;
    }

    ol {
        @apply list-decimal;
    }

    li {
        margin-bottom: var(--phi-0);

        > ul,
        > ol {
            margin-top: var(--phi-0);
            margin-bottom: 0;
        }
    }

    /* Code blocks — AB-3 (T.W8 remediation_1 · D1): the content chips seat on
     * the ONE rung-2 well tone (`bg-well` = `--well-bg`), the same recipe the
     * sibling `.toc` already consumes, never the parallel `--muted` species
     * (which stepped OPPOSITE the well in dark). */
    /* rounded-2xl: documented exception (content element, not a surface) — W3-conventions */
    pre {
        @apply bg-well rounded-2xl overflow-x-auto;
        padding: var(--phi-2);
        margin-bottom: var(--phi-3);
    }

    code {
        @apply text-caption font-mono bg-well rounded;
    }

    /* Inline code — the markdown accent voice (D6, T.W3-5): inline code joins
     * the PLATE-certified `--md-color-accent` the headings already speak — one
     * accent family, certified for the surface it actually sits on. The chip
     * fill joins the well recipe (AB-3), the ground the hljs census re-measures
     * against. X-DS value pass 12 (V12C-03): ONE inline-code rule — every
     * code outside a <pre>, so a label's chip inside <strong> speaks the same
     * register as the prose's chips below it. */
    :not(pre) > code {
        @apply bg-well rounded px-1 py-0.5;
        color: var(--md-color-accent, var(--foreground));
        /* the FORTY-SECOND A: inline code is read in the line it sits in, so
         * it stands at the small rung (14 px at 390), not the caption's 12 */
        font-size: var(--type-small);
    }

    /* Blockquotes */
    blockquote {
        @apply border-l-4 border-border italic text-muted-foreground;
        padding-left: var(--phi-3);
        margin-block: var(--phi-3);
    }

    /* Tables */
    table {
        @apply w-full border-collapse;
        margin-bottom: var(--phi-3);
    }

    th,
    td {
        @apply border border-border;
        padding: var(--phi-1) var(--phi-2);
    }

    th {
        @apply bg-well text-left;
    }

    /* Images */
    /* rounded-2xl: documented exception (content element, not a surface) — W3-conventions */
    img {
        @apply max-w-full h-auto rounded-2xl mx-auto;
        margin-block: var(--phi-3);
    }

    /* Inline math — add breathing room between formulas and surrounding text */
    p div.inline-block:has(> .katex),
    li div.inline-block:has(> .katex) {
        @apply mx-1;
    }

    /* KaTeX display math rows — rendered by <Katex> Vue component.
     * AB-1 (T.W8 remediation_1): a wide formula (the L-a-b lightness row)
     * scrolls inside its own row, never past the card edge.
     * SS8-0267 (X-W6 R1/R10): the row IS glass's FadingScroll port
     * (`.katex-row`, Katex.vue). The X-DS VC5-03 hand-rolled trailing mask
     * and its registered `--katex-row-edge` timeline are retired: glass owns
     * the overflow, both edge feathers and the keyboard stop. This rule only
     * seats the row in the prose rhythm. */
    > .katex-row {
        display: block;
        padding: var(--phi-1) 0 var(--phi-1) var(--phi-3);
        margin-block: var(--phi-1);
        /* A row is a focusable scroll port: a one-line formula (23.2 px)
         * holds the 24 px target floor (WCAG 2.5.8), now that every formula
         * is typeset whether or not it has been scrolled to. */
        box-sizing: border-box;
        min-block-size: 1.5rem;
    }

    /* Horizontal rule — the section divider carries even φ air (U5). */
    hr {
        @apply border-t;
        margin-block: var(--phi-4);
        border-color: var(--md-color-h2, var(--border));
        opacity: 0.3;
    }

    /* Definition lists — the definition binds to its content (U4). */
    dl {
        margin-bottom: var(--phi-3);
    }

    dt {
        margin-bottom: var(--phi-0);
    }

    dd {
        padding-left: var(--phi-3);
        margin-bottom: var(--phi-2);
    }

    /* Task lists */
    ul.contains-task-list {
        @apply list-none pl-0;

        li.task-list-item {
            @apply flex items-center;

            input[type="checkbox"] {
                @apply mr-2;
            }
        }
    }

    /* Callouts or admonitions — the well recipe (AB-3), not the parallel muted. */
    .callout {
        @apply bg-well border-l-4 border-primary rounded-r-2xl;
        padding: var(--phi-2);
        margin-bottom: var(--phi-3);

        &.warning {
            @apply border-yellow-500 dark:border-yellow-400;
        }

        &.danger {
            @apply border-red-500 dark:border-red-400;
        }
    }

    /* Footnotes */
    .footnotes {
        @apply border-t border-border;
        margin-top: var(--phi-4);
        padding-top: var(--phi-3);

        ol {
            @apply text-small;
        }
    }

    /* Footnote links */
    .footnote-ref {
        @apply text-caption;
    }

    /* Footnote definitions */
    .footnote-item {
        @apply text-small;
    }

    /* Tables of contents — T.W3-4 (the F6 ONE-grammar law): the sticky
     * `bg-background z-popover` band is DEAD — it out-stacked `--z-header`
     * and painted an opaque un-feathered band inside the pane (O-11 gate 6;
     * nothing in-card sticks above the pane header). The TOC is a proper
     * in-flow block on the rung-2 well tone (§ Surfaces ladder). */
    .toc {
        @apply bg-well rounded-2xl;
        @apply p-4 mb-4;
        @apply text-foreground;
        @apply first:mt-0 scroll-m-20;
    }

    .toc ul {
        @apply list-none pl-0;
    }

    .toc li {
        @apply mb-2;

        > ul {
            @apply mt-2 mb-0;
        }
    }

    .toc a {
        @apply text-primary hover:underline transition-colors duration-fast;
    }
}

/* o1105-r2 perf: under a drag the headings and links track the colour. A
   transition restarted on every colour frame restyled each of them on every
   animation frame of the drag; they snap until the colour settles. */
:root[data-colour-live] .markdown-wrapper :deep(.markdown-body) :is(h1, h2, h3, h4, h5, h6, a) {
    transition: none;
}
</style>
