<template>
    <PaneShell
        follow
        :gutter="false"
        class="about-pane"
        card-class="about-card"
    >
        <!-- X.W12.c (OA-5 / OA-21) — THE ABOUT PANE FOLLOWS THE ROW. The card is
             the Picker pane's height: `pane-row-follow` is the shell's row
             contract (shell.css), under which this pane never sizes the row it
             shares. The body scrolls INSIDE the card on glass's scroll primitive
             (`FadingScroll`, the scroll port), and the card's `overflow-hidden`
             with its radius clips that port.
             X-DS pass 3 (V3C-01): the PaneHeader and its rule sit ABOVE the port,
             as its siblings, so the body never runs under the title. Sticky inside
             the port, the header relied on a 14%-alpha veil and a backdrop blur
             that never reached content in nested composited scrollers (the KaTeX
             rows printed crisp through the compact title). Seated, the title is
             occluded by construction, the port feathers both edges, and the
             header keeps its rest form (no compact state, so no dead band). A
             seated header paints no veil (the veil is deleted, SS8-0192).
             This comment sits INSIDE the root: a comment beside the root makes
             a dev-mode root fragment, which loses the pane swap's out-in
             continuation (§0ay ESC-W5t-2; measured again here — the next
             inspector pane never mounted). -->
        <!-- S.W4 W4-1 (the S-1 parity half): the de-capsuled selector inlines
             into the title as ONE display-voice line. Its specimen rows read
             the ONE App-provided pipeline (COLOR_MODEL_KEY, App.vue:
             `provide(COLOR_MODEL_KEY, pipeline)`) — ambient since S.W2's
             transposition — so About renders the live per-space conversions
             identically to the picker with NO second provider here (a local
             `useColorPipeline(model)` would double-instantiate the spine:
             a second storage writer + token sink against the W2-1 ONE-pipeline
             law). Both hosts get the W4-1 grammar verbatim (S-21). -->
        <!-- A2-VA-L1-1: the one pane shell, seated (the header above the
             FadingScroll port, X-DS V3C-01) and following the row. -->
        <template #title>
            About the color spaces,
            <!-- T.W4-1: `inline` = the sanctioned host SIZE prop (1em) — the
                 member rides the sentence's display-1 rung + compositor
                 shrink by construction; weight is trigger-owned (F2). -->
            <ColorSpaceSelector
                :model-value="selectedSpace"
                v-model:open="aboutSelectOpen"
                inline
                @update:model-value="pickSpace"
            />
        </template>

        <!-- X-DS pass 4 (V4C-06): no rule under the seated header. The header's
             block-end gap token (PaneHeader) is the one header-to-body rhythm on
             every pane, and the port's own top feather marks a scrolled body,
             as on My Palettes. -->

            <!-- R.W4 Lane C / C1 (U5): consistent sectional + divider padding from
                 the φ ladder — every section clears its Separator by φ (1.618rem),
                 the guide closes at φ² (2.618rem). S.W4-8: the rungs read the
                 promoted `--phi-*` tokens via the style.css spacing bridges,
                 never re-hardcoded arbitrary literals — and at SIDE tier
                 (`pt-*`/`pb-*`), never the `py-*` axis: CardContent carries its
                 own `pt-(--card-pad-section-gap) pb-(--card-pad-block)` defaults
                 and glass-ui's slim `cn` does not conflict-resolve, so an axis
                 utility sorts earlier and silently LOSES the cascade (the former
                 `py-[1.618rem]` here never painted — the card's cqi default did;
                 the W4 seed-rider-2 clause, generalized). -->
            <CardContent ref="factsEl" class="px-3 sm:px-6 pt-0 pb-phi-3">
                <ColorNutritionLabel class="w-full p-0 m-0" :space="shownSpace" />
            </CardContent>

            <!-- c60s (FIFTY-THIRD N): the space worked through for the color
                 on the page. The road is the library's own (space-road.ts),
                 the mixing figure draws with value.js, and the code prints
                 what it returns. The partner and hue path are the figure's,
                 and the code's second block follows them.
                 Repair (the judge on 83c22950c): everything under the label
                 is the companion, and it shows once, whole. Its parts load
                 when the browser is idle, with the KaTeX engine, so the road's
                 formulas typeset in their first frame; it lays out unseen
                 until its faces are in, then fades in (fade.ts). Nothing
                 under "Step by step" moves after it shows: the road grew by
                 its formulas' heights as they typeset on idle, 323 px at a
                 desk with the road in view. -->
            <div
                v-if="companion"
                ref="companionEl"
                class="about-companion flex flex-col"
                :data-veiled="veiled || undefined"
            >
                <CardContent class="px-3 sm:px-6 pt-0 pb-phi-3" data-road-section>
                    <component
                        :is="companion.road"
                        :space="shownSpace"
                        :color="spaceColor"
                        :label="activeSpace.label"
                        :css-color="shown.css"
                    />
                </CardContent>

                <CardContent class="px-3 sm:px-6 pt-0 pb-phi-3" data-mix-section>
                    <component
                        :is="companion.mix"
                        v-model:partner="partner"
                        v-model:hue="hue"
                        :space="shownSpace"
                        :color="spaceColor"
                        :label="activeSpace.label"
                    />
                </CardContent>

                <CardContent class="px-3 sm:px-6 pt-0 pb-phi-3" data-code-section>
                    <component
                        :is="companion.code"
                        :space="shownSpace"
                        :color="spaceColor"
                        :label="activeSpace.label"
                        :partner="partner"
                        :hue="hue"
                    />
                </CardContent>

                <Separator />

                <!-- X-W6.f · X:CSS-1 (f3) — THE GUIDE SECTION STATES ITS OWN STATE.
                     Seven of the eighteen offered spaces have no authored long-form
                     guide, and the section used to render a bare "Detailed Guide"
                     heading over nothing: a `v-if` that silently produced an empty
                     section with a title promising content. The catalog now DECIDES —
                     `doc: null` is an authored decision, not a gap — and the section
                     renders that decision as a sentence, naming the space and pointing
                     at the facts that DO exist, one panel above. -->
                <CardContent
                    class="px-3 sm:px-6 pt-phi-3 pb-phi-4"
                    data-guide-section
                    :data-guide-state="activeSpace.doc ? 'authored' : 'none-authored'"
                    :style="guideFloor ? { minBlockSize: `${guideFloor}px` } : undefined"
                >
                    <h2 class="font-display text-(length:--type-title) mb-phi-3">Detailed Guide</h2>
                    <Markdown
                        v-if="activeSpace.doc"
                        :key="activeSpace.id"
                        :module="activeSpace.doc"
                        :cssColor="shown.css"
                        @ready="guideFloor = null"
                    />
                    <p v-else class="text-small text-muted-foreground" data-guide-empty-state>
                        No long-form guide is written for {{ activeSpace.label }} yet — its
                        definition, white point, gamut, components and conversion paths are
                        stated in full above.
                    </p>
                </CardContent>
            </div>
    </PaneShell>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch, type Component } from "vue";
import { useIntersectionObserver } from "@vueuse/core";
import { Separator } from "@mkbabb/glass-ui/separator";
import { CardContent } from "@mkbabb/glass-ui/card";
import PaneShell from "../../shell/PaneShell.vue";
import ColorNutritionLabel from "./ColorNutritionLabel.vue";
import { resolveColorSpace, type ColorModel, type DisplayColorSpace } from "../../color-session/color-model";
import { SPACE_CATALOG, type SpaceEntry } from "../../color-session/space-catalog";
import { COLOR_MODEL_KEY } from "../../color-session/keys";
import ColorSpaceSelector from "../../shared/ui/ColorSpaceSelector.vue";
import { Markdown, preloadDoc } from "./markdown";
import { katexSettled } from "./katex/engine";
import { fade, fadeOut } from "./fade";
import { useReaderPlace } from "./useReaderPlace";
import type { Partner } from "./space-code";
import type { prepareSpace } from "./prepare";
import { convertColor, type AnyColor, type HueInterpolationMethod } from "@mkbabb/value.js/color";

// The pane reads the one pipeline itself, as the picker does. Handed down as
// props, each step of a drag rendered the shell's row, the slot and this pane.
const { model, cssColor, colourLive } = inject(COLOR_MODEL_KEY)!;
const aboutSelectOpen = ref(false);
const selectedSpace = computed(() => model.value.selectedColorSpace);
function pickSpace(selectedColorSpace: DisplayColorSpace) {
    model.value = { ...model.value, selectedColorSpace };
}

/**
 * c19 repair (the judge on 72e75034a): what the card's body draws, its space
 * and its colour. At rest it follows the model. Across a space change it
 * stands still, on the old space and colour, while the old body fades out,
 * so nothing in a body that is leaving is drawn again (the picker carries
 * the colour into the new space as the change lands, and the old body
 * redrew all of it for that: 129 ms at a desk, mostly a Kelvin mixing ramp);
 * then it takes the model's whole, in one patch (below).
 */
const drawing = (m: ColorModel): { space: DisplayColorSpace; color: AnyColor; css: string } => ({
    space: m.selectedColorSpace,
    color: m.color,
    css: cssColor.value,
});
const shown = shallowRef(drawing(model.value));
const shownSpace = computed(() => shown.value.space);

/**
 * X-W6.f · X:CSS-1 — the guide table lived HERE, keyed by a hand-maintained
 * `MarkdownSpace` union of eleven names, while the selector offered eighteen
 * and the facts table documented thirteen. Three registries, three different
 * answers to "which spaces exist". The catalog is now the one home and the
 * entry carries its own guide decision, so About reads a row rather than
 * indexing a partial map with a cast.
 */
const activeSpace = computed<SpaceEntry>(() => SPACE_CATALOG[shownSpace.value]);

/**
 * The colour as a space holds it (Hex reads RGB's channels). The picker
 * keeps the model's colour in the selected space; a colour that arrives in
 * another (a pasted string mid-switch) is carried across here, so the road
 * always starts from this space's own numbers.
 */
function heldIn(color: AnyColor, space: DisplayColorSpace): AnyColor {
    const target = resolveColorSpace(space);
    if (color.space === target) return color;
    const converted = convertColor(color, target);
    return converted.ok ? (converted.value as AnyColor) : color;
}
const spaceColor = computed<AnyColor>(() => heldIn(shown.value.color, shown.value.space));

/** The mixing figure's two choices; the code's mixing block follows them. */
const partner = ref<Partner["id"]>("opposite");
const hue = ref<HueInterpolationMethod>("shorter");

/**
 * The companion's parts (road, mixing, code) and the KaTeX engine load when
 * the browser is idle, never on the boot path (the engine's rule, engine.ts;
 * highlight.js rides the code's chunk). Mounted with the engine in, the
 * road's formulas typeset in their first frame. The companion is laid out
 * unseen until its faces have loaded (KaTeX's above all; a late face moves a
 * formula), then fades in. A failed engine chunk still lets it show.
 */
const companion = shallowRef<{ road: Component; mix: Component; code: Component } | null>(null);
const companionEl = useTemplateRef<HTMLElement>("companionEl");
const veiled = ref(true);
let prepare: typeof prepareSpace | null = null;
const idle = () =>
    new Promise<void>((resolve) => {
        if (typeof requestIdleCallback === "function") requestIdleCallback(() => resolve(), { timeout: 1500 });
        else setTimeout(resolve, 200);
    });
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
onMounted(async () => {
    await idle();
    const [, road, mix, code, ahead] = await Promise.all([
        katexSettled(),
        import("./SpaceRoad.vue"),
        import("./SpaceMix.vue"),
        import("./SpaceCode.vue"),
        import("./prepare"),
    ]);
    companion.value = { road: road.default, mix: mix.default, code: code.default };
    prepare = ahead.prepareSpace;
    await nextTick();
    await frame();
    await document.fonts.ready;
    await frame();
    if (companionEl.value) fade(companionEl.value, 0, 1);
    veiled.value = false;
});

/**
 * c19: a space change keeps the reader's place (useReaderPlace.ts). The
 * blocks a place is held by: the facts' three (lede, facts, channels), then
 * the companion's sections. The guide keeps its length until the next one
 * is laid out whole (its chunk can arrive after the change, a skeleton
 * between), so the page never shortens for a moment under a reader in or
 * near it; at most `GUIDE_FLOOR_MS`.
 */
const factsEl = useTemplateRef<{ $el: HTMLElement }>("factsEl");
const guideFloor = ref<number | null>(null);
const GUIDE_FLOOR_MS = 4000;
let floorTimer: ReturnType<typeof setTimeout> | undefined;
const SECTIONS = ":scope > [data-road-section], :scope > [data-mix-section], :scope > [data-code-section], :scope > [data-guide-section]";
const blocks = (): HTMLElement[] => [
    ...(factsEl.value?.$el?.querySelector<HTMLElement>("[data-space-facts]")?.children ?? []) as HTMLElement[],
    ...(companionEl.value?.querySelectorAll<HTMLElement>(SECTIONS) ?? []),
];
const place = useReaderPlace(blocks);
onBeforeUnmount(() => clearTimeout(floorTimer));

/**
 * c19: a new space goes out, then in (motion canon: content of two sizes
 * goes out, then in; an exit is never a cut). The body (the facts and the
 * worked sections) fades out from where it stands in six tenths of an
 * arrival, still showing the old space, and the new space fades in over an
 * arrival. A change that lands while the body is leaving is taken when it
 * has left. Before the worked sections have shown, the body takes the new
 * space at once.
 *
 * c19 repair (the judge on 72e75034a: between the out and the in the card
 * stood bare, 107 to 173 ms a cell at full speed and half a second on a
 * throttled phone, while the new space was typeset, highlighted and laid out
 * in one frame three to seven times production's longest). While the old
 * body fades, the new space's slow parts are set ahead, a few at a time
 * between frames (prepare.ts: the road's formulas typeset, the code
 * highlighted), and its guide is fetched (markdown/loaded.ts), so the frame
 * that shows it only looks them up and lays it out. The in starts on the
 * frame after that one, once the new body has been drawn (unseen), so a
 * long first paint never eats the in (WebKit started it under that paint
 * and the new body arrived at nine tenths, a cut).
 */
let changing = false;

/**
 * A change is taken as the model takes the new space, before any pane is
 * patched for it (`flush: "sync"`). A reader that waits for the render finds
 * the picker beside or above the card already patched (its rows set the
 * card's height at a desk, and its own height on a phone), and the change's
 * first reads (the reader's place, where the body stands) measured that
 * half-made page: a 30 ms layout, and a third of a taller view than the
 * reader's.
 */
const latest = (): ColorModel => model.value;

/**
 * Out of sight, the body holds through a drag and takes the settled colour
 * when the drag ends, or as it stands when it comes into sight. On a phone
 * About lies under the picker for the whole of one.
 */
const inSight = ref(false);
useIntersectionObserver(companionEl, (entries) => {
    const last = entries[entries.length - 1];
    if (last) inSight.value = last.isIntersecting;
});
const holding = computed(() => colourLive.value && !inSight.value);

/** At rest, and in sight, the body follows the colour. */
function follow(m: ColorModel) {
    if (holding.value) return;
    if (m.selectedColorSpace === shown.value.space && m.color !== shown.value.color) shown.value = drawing(m);
}
watch(
    model,
    (m) => {
        if (changing) return;
        if (m.selectedColorSpace !== shown.value.space) void change();
        else follow(m);
    },
    { flush: "sync" },
);
watch(holding, () => {
    if (!changing) follow(latest());
});

async function change() {
    changing = true;
    // Read before anything is redrawn: the reader's place, and the guide's
    // length while the old one stands.
    place.read();
    const facts = factsEl.value?.$el;
    const body = companionEl.value;
    const guide = body?.querySelector<HTMLElement>(":scope > [data-guide-section]");
    const guideHeight = guide ? guide.getBoundingClientRect().height : null;
    let leaving: Animation[] = [];
    try {
        if (!veiled.value && facts && body) {
            const next = latest().selectedColorSpace;
            const doc = SPACE_CATALOG[next].doc;
            if (doc) preloadDoc(doc);
            leaving = [facts, body].map(fadeOut).filter((a): a is Animation => !!a);
            await Promise.all([
                ...leaving.map((a) => a.finished.catch(() => undefined)),
                prepare?.(
                    next,
                    heldIn(latest().color, next),
                    SPACE_CATALOG[next].label,
                    partner.value,
                    hue.value,
                    () => latest().selectedColorSpace === next,
                ).catch(() => undefined),
            ]);
        }
        // The model as it stands now: a colour that moved while the body
        // left is taken here (a space that changed again is taken after).
        const m = latest();
        guideFloor.value = guideHeight && SPACE_CATALOG[m.selectedColorSpace].doc !== null ? guideHeight : null;
        clearTimeout(floorTimer);
        floorTimer = setTimeout(() => (guideFloor.value = null), GUIDE_FLOOR_MS);
        shown.value = drawing(m);
        await nextTick();
        place.keep();
        if (leaving.length && facts && body) {
            // Drawn once, unseen (the out holds it at nothing), then in.
            await frame();
            for (const a of leaving) a.cancel();
            fade(facts, 0, 1);
            fade(body, 0, 1);
        }
    } finally {
        for (const a of leaving) a.cancel();
        changing = false;
    }
    // A change that landed in the meantime.
    const m = latest();
    if (m.selectedColorSpace !== shown.value.space) void change();
    else follow(m);
}
</script>

<style scoped>
/* c60s repair: the companion is laid out unseen until it can show whole;
 * hidden, too, so nothing in it takes focus or a pointer before it shows. */
.about-companion[data-veiled] {
    opacity: 0;
    visibility: hidden;
}

/* O1109 · about-pane (owner 2026-11-09: "the picker explanation pane is too
 * large--they should be contained a bit more and centred") — THE COMPANION
 * TAKES THE PICKER'S MEASURE. The inspector is the row's `1fr` remainder
 * (shell.css, THE PER-ROUTE TRACK RATIO), so About stood as wide as the
 * picker's ceiling left over: 699 px at 1440 and 779 px in the one-track 820
 * band, its guide prose running 70 to 78ch. Its ceiling is now the measure the
 * picker plate already stands at (`--picker-measure`, foundation.css), so the
 * pair read as two cards of one measure, and the shell's `mx-auto` centres the
 * pane in whatever column it is handed (a leaving About is `inset: 0 0 auto 0`
 * in the deck, so it centres the same way). The cap sits on the pane ROOT,
 * not the plate: the T-45 blur carrier is the plate's parent's `::before`
 * (shell.css), so a plate narrower than its parent left the carrier's blur
 * band painting the full column behind it. The block axis is unchanged: the
 * row contract (`pane-row-follow`) still sets its height and the body scrolls
 * in its own port. */
.about-pane {
    max-inline-size: var(--picker-measure);
}

/* O1109 repair (adversary defects 1 and 2), re-measured at critique H-02 —
 * STACKED, THE COMPANION IS THE NEXT CARD OF THE DECK, AT THE PICKER'S WIDTH.
 * In one track the picker fills the column, so the two-track cap above bound
 * only at 820 (a 651 px card 64 px in from a 779 px picker, its edges
 * matching nothing) and not at all on phones (the card the picker's width, a
 * screen tall: 366 x 732 at 390). The repair held the card one token in from
 * the picker on each side (`--phi-2`); at 390 that left About 16 px in from
 * the picker above it and from My Palettes in the same deck, a third width
 * on a two-width phone (H-02). Stacked, the picker's measure IS the column,
 * so the companion takes it, as the two-track rule above says, and every
 * card of the deck shares one pair of edges. What contains it is its port,
 * the scene band over sqrt(phi) (the step `--picker-measure` takes off the
 * card measure), so the plate reads as a card under the picker rather than a
 * second screen. The query is the row contract's one-track condition
 * (shell.css), the token values written out as it does; the selector names
 * the row contract's class on this root, one class stronger than the
 * contract's own (`.pane-wrapper--inspector > .pane-row-follow`), so the band
 * ceiling it sets for every companion is narrowed here only. */
@container pane-row not (inline-size >= calc(2 * min(25rem, 100svh) + clamp(0.5rem, 1.25vw, 1.618rem))) {
    .about-pane.pane-row-follow {
        max-inline-size: none;
        max-block-size: calc(var(--scene-band-block) / 1.272);
    }
}

/* THE FORTIETH ORDER, C-1 — UPRIGHT, THE GUIDE FLOWS WHOLE. On an upright
 * phone the document is the one scroller (shell.css, D-20): the port's
 * ceiling above holds in landscape only, where the stacked plates are each
 * one short band. Upright, About is as long as its guide and the page
 * scrolls; it keeps the column's measure from the rule above. */
@container pane-row not (inline-size >= calc(2 * min(25rem, 100svh) + clamp(0.5rem, 1.25vw, 1.618rem))) {
    @media (orientation: portrait) {
        .about-pane.pane-row-follow {
            max-block-size: none;
        }
    }
}
</style>
