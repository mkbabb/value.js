<template>
    <FadingScroll v-if="displayMode" axis="x" class="katex-row" aria-label="Formula">
        <div ref="katexElement" v-html="html"></div>
    </FadingScroll>
    <div v-else class="inline-block" ref="katexElement" v-html="html"></div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef, onMounted, onBeforeUnmount, onUpdated, shallowRef } from "vue";
// SS8-0267 (X-W6 R1/R10): a display formula is a scroll ROW on glass's scroll
// primitive. Wide derivations overflow the card (26 of 37 rows at 390 px, up
// to 352 px off the edge); the port feathers whichever edge holds more of the
// formula and takes keyboard focus, the shape the easing specimen strip
// rides. Inline math stays an inline box. (No template comment: one beside
// the root makes a dev-mode fragment, which drops the scope attribute.)
// X.W11.v1 (A4): glass's FadingScroll always takes keyboard focus
// (`tabindex="0"`) and becomes a named `region` only when it is given a label.
// An unnamed focus stop is A4's nameless control (e2e a11y-control-targets:
// four `.katex-row` stops on `/`), so the row names itself "Formula". The
// KaTeX MathML layer inside the row carries the formula's own reading.
import { FadingScroll } from "@mkbabb/glass-ui/fading-scroll";
// AB-1 (T.W8 remediation_1) — the KaTeX stylesheet is a GLOBAL import, script-
// side. It was `@import "katex/dist/katex.min.css"` INSIDE a `<style scoped>`
// block, which Vite's SFC transform suffixed EVERY selector with this
// component's `[data-v-*]` scope attribute (`.katex[data-v-…]`, `.katex .mord
// [data-v-…]` …). Only this component's ROOT div carries that attr — none of
// the `.katex`/`.mord`/`.katex-mathml` elements `katex.render` injects into it
// do — so all 231 rules matched NOTHING: the HTML layer rendered in the body
// sans, the un-hidden MathML layer painted a second visible copy beside it, and
// the stretchy-brace SVG blew out to 6400px. A script-side import is
// unscopeable by construction — the exact dead-scoped-CSS class the R.W4-C1
// rider cured in Markdown.vue, here cured at the root. The self-hosted
// `KaTeX_*` @font-face rules (S.W4-6 / a409feb) ship through this same import.
//
// X.W11.p2 (COHESION §0ge.1(ii)) — KaTeX loads WITH ITS CONSUMER (engine.ts):
// the engine and its stylesheet are fetched the first time a formula comes
// within a viewport of being seen (the observer's one-viewport lead), or when
// the guide asks for its whole layout (Markdown.vue). Once the engine is in,
// every formula renders on it, seen or not, so the guide's length settles
// once instead of growing formula by formula as it is scrolled.
//
// c19 repair: a formula typesets in its own render (engine.ts `typesetNow`),
// from markup kept per formula, so a road drawn for a new space is one patch
// with its formulas in it, never a patch and then a typeset per formula
// after it (a second layout of the whole card in the same frame).
import { katexEngine, katexIn, loadKatex, typesetNow } from "./engine";

const { expression, displayMode = true } = defineProps<{
    expression: string;
    displayMode?: boolean;
}>();

const katexElement = useTemplateRef<HTMLElement>("katexElement");

/** Set once the engine is in, so a formula drawn before it typesets then. */
const engineIn = shallowRef(katexIn());
const html = computed(() => (engineIn.value ? (typesetNow(expression, displayMode) ?? "") : ""));

// SS8-0272 (VC:83): an error is never colour-only. The failed source is named
// for assistive tech, and the wavy underline (below) marks it for sight.
const nameErrors = () => {
    if (!html.value.includes("katex-error")) return;
    for (const error of katexElement.value?.querySelectorAll(".katex-error") ?? []) {
        error.setAttribute("role", "img");
        error.setAttribute("aria-label", `Formula could not be rendered: ${error.textContent ?? ""}`);
    }
};
onUpdated(nameErrors);

let observer: IntersectionObserver | null = null;
onMounted(() => {
    nameErrors();
    if (!engineIn.value) void katexEngine.then(() => (engineIn.value = true));
    const el = katexElement.value;
    if (!el || engineIn.value) return;
    observer = new IntersectionObserver(
        (entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            observer?.disconnect();
            observer = null;
            void loadKatex();
        },
        { rootMargin: "100% 0px" },
    );
    observer.observe(el);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<style scoped>
/* SS8-0272: the non-colour error cue (KaTeX renders the span into this root). */
:deep(.katex-error) {
    text-decoration: underline wavy;
    text-underline-offset: 0.2em;
}
</style>
