<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { debounce } from "../../../shared/debounce";
import { useReducedFade } from "../../../shell/reducedFade";
import { readClock } from "../composables/useRowGrow";

import hljs from "highlight.js/lib/core";
import css from "highlight.js/lib/languages/css";
// X.W11.p2 — the house code-plate ink rides its consumer (foundation.css no longer imports it).
import "../../../styles/hljs.css";

hljs.registerLanguage("css", css);

// Token ink comes from the house hljs theme (`@styles/hljs.css` — S.W4-8:
// crayon primaries, Fira, dark via `.dark`), consumed through the `.hljs`
// class on the editor below. The former GitHub-css imports + the
// `#hljs-gradient-theme` head-injection swap (a second injection idiom and
// a second dark store) are dead — the theme is static CSS, one source.

const { modelValue, parseVerdict = null } = defineProps<{
    modelValue: string;
    /**
     * The one-line Fira verdict from the last `applyCSS` (W5-11 / P0-1):
     * `null` = the last parse applied; a string = the explicit rejection
     * reason. Drives the destructive border — parse failure is LOUD, and the
     * user's text is never touched while they're authoring it.
     */
    parseVerdict?: string | null;
}>();

const emit = defineEmits<{
    "parse": [css: string];
}>();

const editorRef = useTemplateRef<HTMLElement>("editorRef");
const hasError = computed(() => parseVerdict != null);

// ── The editor truce (W5-11 / P1-4) ──
// The editor NEVER rewrites the user's text while it has focus — no caret
// re-seating, no literal normalization mid-thought. Model→editor writes
// happen only while blurred (stop drags, resets, seed-from-palette), plus
// one re-sync on blur when the authored text parsed clean (the canonical
// form is the readout of record once authoring ends). A failed parse keeps
// the user's text verbatim alongside the verdict — WIP is never destroyed.
const focused = ref(false);

function highlight(code: string): string {
    try {
        return hljs.highlight(code, { language: "css" }).value;
    } catch {
        return code;
    }
}

function render(code: string) {
    if (editorRef.value) editorRef.value.innerHTML = highlight(code);
}

const debouncedParse = debounce((text: string) => {
    emit("parse", text);
}, 500);

function onInput() {
    const text = editorRef.value?.textContent ?? "";
    debouncedParse(text);
}

function onFocus() {
    focused.value = true;
}

function onBlur() {
    focused.value = false;
    // Authoring ended: if the text is in a clean (applied) state, settle the
    // editor on the canonical serialization. A rejected text stays verbatim.
    if (!hasError.value) {
        holdForGlide();
        render(modelValue);
    }
}

// Model changes land in the editor ONLY while it is not focused.
watch(() => modelValue, (newVal) => {
    if (focused.value) return;
    holdForGlide();
    render(newVal);
});

// OD19 repair 1 (C1-V-05): the mount paints the text PLAIN and leaves the
// highlighting to an idle slice. hljs's tokenizer ran inside the incoming
// pane's mount frame on the Home → Gradient switch (12–13 ms of a 72–93 ms
// frame on ANGLE-Metal, `OD19/value/after/repair-1/v05/`), for a well that sits
// below the fold. The plain text is the same characters in the same box, so
// the crayons arrive with no layout change. Safari has no
// `requestIdleCallback`; a short timer stands in.
let cancelIdle = () => {};
onMounted(() => {
    if (editorRef.value) editorRef.value.textContent = modelValue;
    const paint = () => {
        if (!focused.value) render(modelValue);
    };
    if (typeof requestIdleCallback === "function") {
        const id = requestIdleCallback(paint, { timeout: 1000 });
        cancelIdle = () => cancelIdleCallback(id);
    } else {
        const id = window.setTimeout(paint, 200);
        cancelIdle = () => window.clearTimeout(id);
    }
});
onBeforeUnmount(() => cancelIdle());

// THE WELL GLIDES TO ITS NEW HEIGHT (CONVERGE §1: nothing changes instantly;
// judge c20, should-fix 1). A model write that gains or loses a line (a stop
// minted or removed, a drag whose text wraps anew) stepped the well 27 px at
// 1440 and 52 px on a phone in one frame, while the easing rows above it grow
// and fold on their tween. Now the write holds the well at the height it stood
// at (known without a read: an observer keeps it while the well is at rest),
// the new text goes in under the hold, and the next frame, whose layout the new
// text makes due anyway, reads the well's height once and glides there on the
// rows' clock, the text clipped to the moving edge. Nothing reads layout in the
// patch (judge N4), and the frame the text changes in still draws the old
// height. (The observer cannot start the glide itself: an answer that resizes
// what it watched bounces every observed box around it, the page's port
// included, and the engine reports a resize loop.) While the visitor types the
// well grows with the text at once, as any field does; under reduced motion it
// steps, as the rows above it do (the owner's open call).
const { reduced } = useReducedFade();
/** The well's height at rest, as last laid out. */
let shown = 0;
/** The frame that starts the glide, while the well is held for it. */
let due = 0;
let glide: Animation | null = null;
let sizes: ResizeObserver | null = null;

function holdForGlide() {
    const el = editorRef.value;
    if (due || !el?.isConnected || !shown || reduced.value || typeof el.animate !== "function") return;
    // A glide on its way holds the well itself; it is re-aimed from where it stands.
    if (!glide) el.style.blockSize = `${shown}px`;
    el.style.overflow = "clip";
    due = requestAnimationFrame(startGlide);
}

function startGlide() {
    due = 0;
    const el = editorRef.value;
    if (!el) return;
    const from = glide ? el.getBoundingClientRect().height : shown;
    glide?.cancel();
    glide = null;
    el.style.blockSize = "";
    const to = el.isConnected ? el.getBoundingClientRect().height : 0;
    if (!to || Math.abs(to - from) < 1) {
        el.style.overflow = "";
        if (to) shown = to;
        return;
    }
    shown = to;
    const c = readClock();
    const run = el.animate([{ blockSize: `${from}px` }, { blockSize: `${to}px` }], {
        duration: c.rows,
        easing: c.standard,
    });
    glide = run;
    const done = () => {
        if (glide !== run) return;
        glide = null;
        el.style.overflow = "";
    };
    run.finished.then(done, done);
}

onMounted(() => {
    const el = editorRef.value;
    if (!el || typeof ResizeObserver !== "function") return;
    sizes = new ResizeObserver(([entry]) => {
        const height = entry?.borderBoxSize?.[0]?.blockSize;
        if (height && !due && !glide) shown = height;
    });
    sizes.observe(el);
});
onBeforeUnmount(() => {
    sizes?.disconnect();
    if (due) cancelAnimationFrame(due);
    due = 0;
    glide?.cancel();
});
</script>

<template>
    <div class="flex flex-col gap-1.5">
        <!-- X-DS value pass 12 (V12C-01): no height cap. The block form
             (V11C-02) sets one stop per line, so the old 12rem cap cut a
             5-stop gradient mid-stop inside a nested scroller; the well grows
             with its text and the pane's own port is the one scroller. -->
        <div
            ref="editorRef"
            contenteditable="true"
            spellcheck="false"
            role="textbox"
            aria-label="Gradient CSS"
            :aria-invalid="hasError || undefined"
            class="code-editor hljs text-mono-small leading-relaxed p-3 rounded-lg border min-h-[5rem] whitespace-pre-wrap wrap-break-word outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            :class="[hasError ? 'border-destructive' : 'border-card-edge']"
            @input="onInput"
            @focus="onFocus"
            @blur="onBlur"
        />
        <!-- The one-line Fira verdict (W5-11): explicit destructive failure —
             never a silent partial apply, never a stolen caret. -->
        <!-- text-mono-SMALL, deliberately: the verdict quotes code literals,
             and text-mono-caption is the UPPERCASE caption token (the P1-7
             label-costume trap — case-sensitive code never wears it). -->
        <p
            v-if="parseVerdict"
            data-testid="gradient-parse-verdict"
            class="font-mono text-mono-small text-destructive"
            role="status"
        >
            {{ parseVerdict }}
        </p>
    </div>
</template>

<style scoped>
/* X-DS pass 4 (V4C-03): the code sits on the code paper its crayons are
   certified on (`--code-ground`, hljs.css), not on a translucent wash over the
   aurora. Scoped, so it outranks `.hljs { background: transparent }`. */
.code-editor {
    background: var(--code-ground);
    /* The copy action sits in the well's top inline-end corner (the
       visualizer's seat), so the text keeps clear of it. */
    padding-inline-end: 3rem;
}

/* A field under 16 px makes iOS zoom the page when it takes focus. glass's
   inputs hold that floor on a coarse pointer (`--field-text-floor`); this
   contenteditable is the site's own, so it takes the same floor. */
@media (pointer: coarse) {
    .code-editor {
        font-size: var(--field-text-floor, 1rem);
    }
}

/* The verdict edge eases in only where motion is wanted (X-W6 · X.W6.e — e2):
   a reduced-motion reader gets the error border at once, structurally. */
@media (prefers-reduced-motion: no-preference) {
    .code-editor {
        transition:
            border-color var(--duration-normal) var(--ease-standard),
            box-shadow var(--duration-normal) var(--ease-standard);
    }
}
</style>
