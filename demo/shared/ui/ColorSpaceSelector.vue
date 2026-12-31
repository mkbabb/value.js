<template>
    <!-- S.W4 W4-1 (S-1 + S-14) — TITLE-AS-COMPONENT: the veil capsule, the
         catalog caption, and the per-row index are EXCISED. The space name is
         the plate TITLE — a bare ghost trigger sitting directly on the field
         like every other piece of plate typography. The Select root is
         renderless; the title IS this component's first painted node. -->
    <Select
        v-model:open="openModel"
        :model-value="space"
        @update:model-value="onSelect"
    >
        <!-- The trigger OWNS its face — ALL FOUR AXES (T.W4-1 · O-10a; the
             S-21 law extended to weight): `font-display italic` + the scoped
             font-size/font-weight below live on the trigger's own class list,
             host-independent by construction. WEIGHT rides the :root
             `--type-weight-display` pin (the About-700 inheritance bug —
             t-title-typography F2 — is dead: weight no longer inherits from
             any host heading). SIZE is the ONE sanctioned host prop (F3):
             the picker plate keeps the explicit display-3 rung (Q11a — two
             token steps, ×φ, above the retired audacious/display-1 basis;
             the producer trigger ladder tops out at display-1, so the rung
             lands as the exact shipped token in the scoped block — the P10
             size-station consume is the BOOKED swap); the About host passes
             `inline` and the trigger inks `1em`, riding its sentence (and
             its compositor shrink) by construction. The ink ladder rides
             `--space-title-ink` so the scoped block owns rest/hover/open as
             ONE grammar in both hosts. The caret is the ONLY rest
             affordance — producer-owned glyph; size + nudge are em-relative
             so the affordance holds its optical ratio at every rung (a
             fixed-px caret/underline reads hairline at the ×φ landing). -->
        <!-- Open-state caret (seed rider 1, DISCHARGED-BY-PRODUCER): glass-ui's
             SelectTrigger chevron now keys off the TRIGGER's data-state
             (`in-data-[state=open]:rotate-180`, SelectTrigger.vue — the L18
             letter item, shipped at tranche/BG) on the spring + punch clock.
             The rotation is producer-owned; the demo carries NO consumer
             rotation utility — re-adding one would shadow the shipped fix. -->
        <SelectTrigger
            aria-label="Select color space"
            data-accent-reader
            :class="[
                'space-trigger inline-flex w-fit h-fit align-baseline font-display italic tracking-tight select-none [&>span]:overflow-visible [&>span]:line-clamp-none [&>span]:block [&_svg]:translate-y-[0.06em]',
                inline ? 'space-trigger--inline' : '',
            ]"
        >
            <!-- COLD LOAD (owner 2026-11-16, the motion law): the title is
                 written here, not read back from the rows. reka's SelectValue
                 prints the text of the registered option, and the rows
                 register only on the client (the list is never rendered
                 closed), so the prerendered `/` painted the plate with no
                 title and "OKLCh" appeared at hydration in one frame. The
                 catalog's own label is the text the option carries. -->
            <SelectValue class="w-full">{{ SPACE_CATALOG[space].label }}</SelectValue>
        </SelectTrigger>
        <!-- The specimen catalog stays — all glass belongs to the dropdown,
             never the title (W4-1 open-state law). Rows are SPECIMEN entries:
             display-face name, WatercolorDot swatch, live per-space
             conversion (identical in both hosts — see the injection note).

             X-W6.f · X:CSS-1 — the rows iterate SPACE_CATALOG_ENTRIES, the
             KEY-PRESERVING catalog list: `row.entry.id` already IS a
             `DisplayColorSpace`, so the render-boundary cast that `Object.entries`
             forced (its keys widen to `string`) is unspellable here rather than
             merely removed. -->
        <!-- X.W12.t · UIA-V-5 — the anchored list never leaves a phone
             screen: it is capped at reka's own available width (the
             collision-bounded room the floating layer measures), and the
             caption's char-budget box yields to that cap (`min(…, 100%)`) so
             its `truncate` applies. The cap is the anchored form's only: glass's
             sheet form (`data-form="sheet"`) spans the screen, and the cap left
             it 32 px short of the edge (358 of 390). -->
        <SelectContent
            align="start"
            class="[&:not([data-form=sheet])]:max-w-(--reka-select-content-available-width)"
            style="--select-dot-color: var(--accent-live)"
            @leave-finished="onListLeft"
        >
            <SelectGroup>
                <!-- X.W12.t · UIA-V-66 / UIA-V-212 — glass's own row: its
                     padding (`py-1.5`, the start-indicator gutter) and its
                     selection dot, inked by the accent through glass's
                     `--select-dot-color` knob on the content, so the selected
                     row reads apart from the highlighted one. The name steps
                     two rungs down (title → subheading): 6 of 18 rows show in
                     the capped list, not 4. -->
                <SelectItem
                    v-for="row in rows"
                    :key="row.entry.id"
                    :value="row.entry.id"
                    :data-space="row.entry.id"
                >
                    <!-- Default slot = SelectItemText: the display-face
                         name ONLY (reka's SelectValue clones this node
                         into the trigger — the swatch/conversion must
                         stay in the #description row). T-40a (T.W6.5 row
                         10): the letterform is NON-BOLD by the owner's word
                         — the weight pin lives on `.specimen-name` below;
                         the former selected-row `font-semibold` dies with
                         the bold (selection speaks through the specimen
                         dot's idle-opacity step, never through weight). -->
                    <span
                        class="specimen-name font-display italic text-subheading leading-tight"
                    >{{ row.entry.label }}</span>
                    <template #description>
                        <span class="flex items-center gap-2 min-w-0">
                            <!-- X-W6.f · f8 — EIGHTEEN DOTS, EIGHTEEN
                                 SILHOUETTES. `seed` is the producer's own
                                 shape/wet-edge PRNG salt: seeding it with the
                                 space id gives each row its own border-radius
                                 silhouette, and picks its wet edge from the
                                 page's pooled filters by the same hash
                                 (identical `seed 240` across all 18 was the
                                 defect). The dead `tag` prop — WatercolorDot
                                 declares no such prop — is deleted. -->
                            <WatercolorDot
                                :color="dotColor"
                                :seed="row.entry.id"
                                class="specimen-dot shrink-0"
                                :class="space === row.entry.id ? '' : 'specimen-dot-idle'"
                            />
                            <span
                                v-if="row.specimen"
                                class="specimen-caption text-mono-small lowercase truncate"
                                :data-specimen-form="row.specimen.form"
                                :data-out-of-gamut="String(row.specimen.outOfGamut)"
                                :style="{ '--specimen-char-budget': SPECIMEN_CHAR_BUDGET }"
                            >
                                {{ row.specimen.text }}
                            </span>
                        </span>
                    </template>
                </SelectItem>
            </SelectGroup>
        </SelectContent>
    </Select>
</template>

<script lang="ts">
import type { PickerColor } from "../../color-session/picker-color";
import type { DisplayColorSpace } from "../../color-session/color-model";
import type { Specimen } from "../../color-session/format-color";
import { SPACE_CATALOG_ENTRIES } from "../../color-session/space-catalog";
import { formatSpecimen } from "../../color-session/format-color";

// The FORTIETH order, E-2 (a popup's first frame within 100 ms): the list's
// eighteen specimen lines (the kelvin row's inverse is a 39,001-step search)
// were computed in the press that opens it, on the sheet's first frame. They
// are now computed on idle once the colour has held still for SETTLE_MS, and
// held for that colour (both hosts, the picker plate and About, read the one
// set), so the open reads them. A colour that changed since (the list opened
// at once after a drag) still computes them in the open, as before; the lines
// are never filled in after the sheet is up.
const SETTLE_MS = 250;
let held: { color: PickerColor; lines: ReadonlyMap<DisplayColorSpace, Specimen> } | null = null;
let settleTimer = 0;

function specimenLines(color: PickerColor): ReadonlyMap<DisplayColorSpace, Specimen> {
    if (held?.color === color) return held.lines;
    const lines = new Map(SPACE_CATALOG_ENTRIES.map((entry) => [entry.id, formatSpecimen(color, entry.id)] as const));
    held = { color, lines };
    return lines;
}

function settleSpecimens(color: PickerColor): void {
    if (held?.color === color || typeof window === "undefined") return;
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
        const ready = () => void specimenLines(color);
        if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(ready, { timeout: 1000 });
        else window.setTimeout(ready, 0);
    }, SETTLE_MS);
}
</script>

<script setup lang="ts">
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@mkbabb/glass-ui/select";
import { WatercolorDot } from "./watercolor-dot";
import { computed, inject, onDeactivated, ref, watch } from "vue";
import { resolveColorSpace } from "../../color-session/color-model";
import { SPACE_CATALOG } from "../../color-session/space-catalog";
import { SPECIMEN_CHAR_BUDGET } from "../../color-session/format-color";
import { COLOR_MODEL_KEY } from "../../color-session/keys";
import { afterPaint } from "../../shell/afterPaint";

const { inline = false } = defineProps<{
    /** The ONE sanctioned host axis (T.W4-1 · S-21 restated): `inline` hosts
     *  (the About sentence) ink `1em` and ride the sentence's rung + shrink;
     *  the default is the picker plate's explicit display-3 rung (Q11a). */
    inline?: boolean;
}>();

/**
 * X-W6.f · X:CSS-1 (f7) — THE BOUNDARY IS THE DOMAIN TYPE. The former wide
 * `modelValue: string` prop plus its hand-written emit let every host bind a
 * bare string and widen the payload back to `any` in its handler; all three
 * holes were spellable because the contract was. `defineModel<DisplayColorSpace>`
 * makes them unspellable: a host binding a non-member is a compile error, which
 * is why f7's evidence is `vue-tsc` plus a `@ts-expect-error` witness and never
 * lint (eslint exits 0 with all three holes present).
 */
const space = defineModel<DisplayColorSpace>({ required: true });
const openModel = defineModel<boolean>("open", { required: true });
// A2-VA-L2-11 — a popup never outlives its pane (shell/usePanePopups.ts): close on deactivate.
onDeactivated(() => {
    openModel.value = false;
});

// The color-model injection (the S-1 parity half): since S.W2's transposition
// App provides the ONE pipeline app-wide (COLOR_MODEL_KEY, App.vue), so BOTH
// hosts — the picker and About — resolve the same instance ambiently and the
// specimen rows carry the live per-space conversion identically. The default
// stays null-tolerant: a future host outside any provider renders the catalog
// without the conversion line rather than crashing. (Adjudicated deliberate —
// ColorSpaceSelector L-5(b), not a masking fallback.) The selection dot reads
// the safe accent from its root token (`--accent-live`), like the title.
const colorModel = inject(COLOR_MODEL_KEY, null);

/**
 * The catalog rows. Each carries its own `DisplayColorSpace` and — when a
 * pipeline is present — the ONE specimen for the live colour in that space:
 * one call, one digit policy, one declared grammar, gamut measured and marked.
 *
 * X.W12.a · OA-19 — the specimens compute ONLY while the menu is open (and
 * through its leave, below). The
 * producer Select keeps its items rendered while closed (SelectValue reads the
 * selected item's text), so the former "SelectContent unmounts when closed"
 * premise was false at the bytes: every drag frame re-ran eighteen per-space
 * conversions in each of the two hosts — the kelvin inverse among them, a
 * 39,001-step search — and the drag trace named it the top JS cost. The rows
 * (and the SelectValue text) stay; only the live conversion line waits for
 * the menu that shows it.
 */
// o1105-r2 perf: the rows' dots likewise take the live colour only while the
// menu is open; closed, they hold the colour they last showed. The colour is
// read here, from the pipeline, not passed as a prop: a live prop re-rendered
// this component and its eighteen rows in both hosts on every frame of a drag
// (the top Vue patch cost of a drag at 4x CPU), with the menu closed.
const dotColor = computed<string>((shown) =>
    openModel.value || shown === undefined ? (colorModel?.cssColor.value ?? "currentColor") : shown,
);
// The rows keep their lines through the list's leave (glass 11.1.1): shown
// from the open until glass's `leave-finished`, so a closing list keeps its
// height and its text while it fades; dropping them on the close re-laid the
// leaving rows out to their names alone. A close turned back by a reopen
// sends no `leave-finished`, so the lines stay.
const listShown = ref(openModel.value);
watch(openModel, (open) => {
    if (open) listShown.value = true;
});
function onListLeft(): void {
    if (!openModel.value) listShown.value = false;
}
const rows = computed(() => {
    const color = colorModel && listShown.value ? colorModel.model.value.color : null;
    const lines = color ? specimenLines(color) : null;
    return SPACE_CATALOG_ENTRIES.map((entry) => ({
        entry,
        specimen: lines?.get(entry.id) ?? null,
    }));
});
// E-2: the lines are made ready on idle once the colour settles, so the press
// that opens the list reads them (both hosts share one set per colour).
watch(
    () => colorModel?.model.value.color,
    (color) => {
        if (color) settleSpecimens(color);
    },
    { immediate: true },
);

/** The space chosen and not yet taken. */
let chosen: DisplayColorSpace | null = null;

/**
 * X-W6.f · X:CSS-1 (f9) — ONE COMMAND, ONE HOME. The space switch used to be
 * two halves in two files: this component emitted a bare string, and a WATCHER
 * in a peer component (`ColorPicker.vue`) noticed the model had changed and
 * converted the colour. The control did not own its own command, and About —
 * which hosts the same control — only worked because the picker happened to be
 * mounted beside it. The switch lands here, once: the model takes the new
 * space, then the pipeline's own `updateToColorSpace` converts the live colour
 * into it. `updateModel` writes the ONE ref synchronously
 * (`useColorPipeline.ts`), so the conversion reads the space just set.
 */
function onSelect(value: string | number) {
    if (!isDisplayColorSpace(value)) return;
    openModel.value = false;
    // The press is the list closing, and it is on screen first: the new space
    // re-reads the page and redraws the picker and About, which held the
    // list's first closing frame for 600 to 900 ms on a phone.
    chosen = value;
    afterPaint(() => {
        // A second choice before the frame has painted takes this one's place.
        if (chosen !== value) return;
        chosen = null;
        space.value = value;
        colorModel?.updateToColorSpace(resolveColorSpace(value));
    });
}

/**
 * The producer boundary. `Select` declares its payload as `string | number`,
 * because it knows nothing about colour spaces; the catalog is what turns one
 * into a `DisplayColorSpace`. A GUARD, not a cast — it discharges the claim at
 * runtime against the same total record the options were rendered from, so it
 * cannot drift from them and nothing outside the union can reach the model. The
 * false branch is unreachable by construction (every option IS a catalog key);
 * it exists because the producer's type permits a value the catalog does not,
 * and silently ignoring such a value is the only answer that invents nothing.
 */
function isDisplayColorSpace(value: string | number): value is DisplayColorSpace {
    return typeof value === "string" && value in SPACE_CATALOG;
}
</script>

<style scoped>
/* W4-1 — the full affordance grammar, bound.
 *
 * REST: the title ink sits just shy of full strength (86% alpha of the
 * safeAccent) so hover has somewhere to deepen TO; the caret is the only
 * affordance — no background, border, radius, padding rhythm, or shadow.
 *
 * HOVER (hover-capable pointers only): the editorial link grammar — the ink
 * deepens to full strength and a 1px underline in the same ink enters at 3px
 * offset, AS INK (text-decoration-color fade), never as surface. The
 * letterforms never move; the decoration box is present from rest
 * (transparent), so zero layout shift. A hover that paints a background/veil
 * is a named regression of W4-1 itself.
 *
 * OPEN: the title HOLDS the hover ink (data-state="open"); the caret's 180°
 * rotation is producer-owned (glass-ui SelectTrigger chevron — spring clock,
 * PRM re-aliased). All glass belongs to the SelectContent.
 *
 * Reduced motion: these are ink fades and move nothing, so they keep their
 * clocks (glass's guard, since 11.1.1, stills only glass's own and utility
 * motion).
 */
.space-trigger {
    /* X-W7L (glass 8.0.0+, `7df2ec26`/`49c38506`): SelectTrigger's
     * `variant="ghost"` arm is gone with no alias — every trigger composes the
     * control register (`.control-surface` + `.glass-control-edge` +
     * `.glass-capsule-hover`). The colour-space TITLE is not a picker plate (the
     * W4-1 open-state law: all glass belongs to the dropdown, never the title),
     * so the title owns its bare paint here; unlayered scoped CSS outranks the
     * library's `@layer components` register at rest and on hover alike.
     * Measured at 10.1.0 before this rule: a 1px border, three inset rims and
     * a veil gradient on the title (m-trap-probe). */
    background: none;
    border: none;
    box-shadow: none;
    /* X-DS pass 1 (V1-06): the register's backdrop blur was the one property
     * the bare paint missed — clipped to the pill radius it sat behind the
     * title as a dark lens over the tinted plate. */
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    /* X.W11.p3b (COHESION §0gl.12): the title ink is the safe accent read
     * from its root token — `--accent-live` is the SAME SAFE_ACCENT_KEY
     * computation, mirrored by the boot writer (useAtmosphereBoot) and
     * resolved per scheme — never a setup-time inline value, which the
     * prerendered first view would have to guess before it knows the scheme. */
    --space-title-ink: var(--accent-live);
    color: color-mix(in srgb, var(--space-title-ink) 86%, transparent);
    transition: color var(--duration-fast) var(--ease-standard);
    /* T.W4-1 — the ×φ landing (Q11a: the glass-ui ladder is the sizing
     * AUTHORITY; two token steps = one full golden rung). The producer
     * trigger's size grammar tops out at audacious→display-1, so the plate
     * rung lands HERE as the exact shipped token — never a minted value —
     * on the trigger's own class list (unlayered scoped beats the layered
     * `text-dropdown` utility the producer size rung feeds). BOOKED SWAP:
     * retires onto the P10 SelectTrigger size station the day it ships. */
    /* T.W8-WR-4 (T-51) — THE TITLE STEP-DOWN: the owner's "the 'lab' text
     * should be a bit smaller, go down a golden-typography step by 1 or 2"
     * brackets the T-2 "1.5× bigger" ruling from BOTH sides. The LANDED
     * default steps down ONE golden rung — `--type-display-3` (67.78px @1440)
     * → `--type-display-2` (53.28px @1440); zero mint, Q11a working exactly as
     * ruled (the token ladder is the sizing authority). The far bracket pole
     * (down two, `--type-display-1` = 41.89px @1440) rides the roster —
     * owner-judged. The step-down also shrinks the header band, easing the
     * title↔readout seam (the WR-4 seam half lands in ColorComponentDisplay). */
    font-size: var(--type-display-2);
    /* The non-bold edict, host-independent BY CONSTRUCTION (the F2 kill:
     * About's h3 700 can no longer reach the trigger through inheritance).
     * Rides the :root pin — the P10 weight-tokenization booked swap. */
    font-weight: var(--type-weight-display);
    /* Em-relative caret gutter (was gap-2 = 0.19em at the display-1 basis —
     * the same optical ratio carried up the rung). */
    gap: 0.19em;
    /* The excision, enforced (seed rider 2): the producer's control padding
     * (`px-3 py-2`) must NOT survive — the title sits flush with the plate's
     * typography grid. This SCOPED block outranks the utility list (unlayered
     * beats @layer utilities); glass-ui's slim `cn` does not resolve a p-0
     * against the producer's px-3. The bottom is descender room for the
     * italic face, not a padding rhythm — em-relative so it scales with the
     * rung (0.095em ≈ the 0.25rem it carried at the display-1 basis). */
    padding: 0 0 0.095em;
    margin: 0;
    /* X.W12.t · OA-54 / UIA-V-479 — the caret is the text trigger's rest
     * affordance ("hover and press affordance comes from ink and the
     * chevron"): glass's chevron reads its alpha from this token (0.5 at
     * 7.0.0), so the caret draws in the title's own ink, not a faint tint. */
    --select-chevron-opacity: 1;
}
/* o1105-r2 perf: the title ink tracks the colour under a drag and snaps; the
   fade is for a discrete pick. */
:root[data-colour-live] .space-trigger {
    transition: none;
}

/* The inline host (About): the trigger rides its SENTENCE — size 1em means
 * the member inherits the h3's rung AND its compositor shrink with zero
 * per-host keyframe wiring (t-title-typography F3's desync cure). */
.space-trigger--inline {
    font-size: 1em;
}

/* On touch the About heading's space word answers a 44 px target: at the
 * heading's rung it stood 38 px tall at 390, under the touch floor. The
 * trigger's own pseudo-element reaches past its box on the block axis, so the
 * hit area grows and the heading's line, the word and its ring hold still. */
@media (pointer: coarse) {
    .space-trigger--inline {
        position: relative;
    }
    .space-trigger--inline::after {
        content: "";
        position: absolute;
        inset-inline: 0;
        inset-block: min(0px, calc(50% - var(--touch-target, 2.75rem) / 2));
    }
}

/* Em-relative caret (T.W4-1): the producer chevron ships h-4/w-4 fixed px —
 * at the ×φ title that reads as a shrunken foreign glyph. 0.382em (φ⁻²) is
 * today's exact optical ratio (1rem at the 41.89px display-1 cap), carried
 * as a ratio so both hosts and every band keep the same caret weight. */
.space-trigger :deep(svg) {
    width: 0.382em;
    height: 0.382em;
}

/* text-decoration does not propagate into flex items — the underline lives
 * on the cloned SelectValue label span itself. Thickness/offset are
 * EM-RELATIVE (T.W4-1): the 1px/3px pair read hairline at the ×φ landing —
 * 0.024em/0.072em are the same pair expressed as the display-1-basis ratio,
 * so the editorial link grammar holds its weight at every rung. */
.space-trigger > :deep(span) {
    text-decoration-line: underline;
    text-decoration-thickness: 0.024em;
    text-underline-offset: 0.072em;
    text-decoration-color: transparent;
    transition: text-decoration-color var(--duration-fast) var(--ease-standard);
}

@media (hover: hover) {
    .space-trigger:hover {
        color: var(--space-title-ink);
    }
    .space-trigger:hover > :deep(span) {
        text-decoration-color: currentColor;
    }
}

.space-trigger[data-state="open"] {
    color: var(--space-title-ink);
}
.space-trigger[data-state="open"] > :deep(span) {
    text-decoration-color: currentColor;
}

/* X.W12.t · OA-54 / UIA-V-480 — THE FOCUS RING, ON THE FIELD CORNER. The
 * ring is glass's own (`.focus-ring`, on its trigger). The text trigger's only
 * surface is that ring, so it takes the large-holder role token
 * `--radius-field` (glass DESIGN.md radius table; O-58): a stadium round a
 * display-type title is the shape the owner ruled out ("the large dropdowns
 * should not be so rounded"). */
.space-trigger:focus-visible {
    border-radius: var(--radius-field);
}

.specimen-dot {
    width: 0.875rem;
    height: 0.875rem;
    display: inline-block;
}
.specimen-dot-idle {
    opacity: 0.35;
}

/* T-40a (T.W6.5 row 10) — "Dropdown options should not be bold" (§0.6
 * t33-audit-06). Root: glass-ui's `text-title` @utility hardcodes
 * `font-weight: 700` (semantic.css:132) — a UTILITY hardcode, not a token.
 * The W4-1 idiom, applied to the option letterforms: the surface's OWN class
 * list pins the display weight through the `:root --type-weight-display` pin
 * (= 400, style.css) — unlayered scoped beats the layered utility. BOOKED
 * SWAP: the pin retires the day P10 weight-tokenization lands (the producer
 * cure). The pin travels with reka's SelectValue clone into the trigger by
 * construction (the class rides the node). */
.specimen-name {
    font-weight: var(--type-weight-display);
}

/* T.W6.5 row 8 — the `opacity-60` guard-then-alpha survivor dies (§5.2: the
 * F-4 class W3-5 killed elsewhere). The specimen conversion line speaks the
 * CERTIFIED de-emphasis rung — the D6 contract's stamped token — never a
 * post-hoc alpha over an already-resolved ink. The rung is the one seated on
 * the list's own ground (`--muted-foreground`, shell.css): the floating plate's
 * on a desk, the scheme's on a phone's opaque sheet. `--ink-muted` is the
 * resting plate's, and on the cream sheet with a dark colour it was near-white
 * (1.08:1). */
.specimen-caption {
    color: var(--muted-foreground);

    /* X-W6.f · X:CSS-1 (f4) — THE BOX IS SIZED BY THE DIGIT POLICY.
     *
     * The caption used to sit in a hand-picked `max-w-[16rem]` — a 234px box
     * that 16 of 18 rows overflowed, worst 723px, every one of them silently
     * ellipsised by `truncate`. The width is now DERIVED: the box is exactly
     * `SPECIMEN_CHAR_BUDGET` characters wide, and the budget is the measured
     * maximum the one digit policy can emit (specimen-format.ts). Text and box
     * are therefore sized by the same number and cannot drift apart — no px
     * literal to re-tune when a space or a digit changes.
     *
     * `1ch` is the advance of `0`, which in a monospaced face IS the advance of
     * every glyph — so the `ch` arithmetic is exact ONLY with no tracking. The
     * line sits on the small mono rung (`text-mono-small`, 14 px at 390; the
     * caption rung was 12.2 px there, under the 14 px floor for text that is
     * read), and its quieter ink, not a smaller size, says it is secondary.
     * NOTHING SHRINKS: the box grew to hold the sentence, the sentence was not
     * shrunk to fit the box. */
    letter-spacing: normal;
    max-width: min(calc(var(--specimen-char-budget) * 1ch), 100%);
}

/* OUT OF GAMUT: the row prints the colour as the space can hold it, and the
 * house gamut ink (`--gamut-edge`, the plate's contour ink) underlines it. The
 * underline is the whole mark; there is no sentence. */
.specimen-caption[data-out-of-gamut="true"] {
    text-decoration-line: underline;
    text-decoration-style: wavy;
    text-decoration-color: var(--gamut-edge);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.25em;
}
</style>
