<template>
    <div
        ref="paneShell"
        class="pane-shell picker-shell flex flex-col relative min-w-0 w-full mx-auto h-auto max-h-full"
        :data-arrival="arrival"
    >
        <!-- The shell never self-clamps (R.W3 Lane A / A4 — the grid owns the
             clamp via the .pane-container min() formula; the mobile slot wrapper
             owns the sub-lg width). -->
        <Card
            tier="resting"
            class="picker-plate relative flex flex-col rounded-card min-w-0 flex-none lg:flex-1 min-h-0 max-h-full overflow-hidden lg:overflow-visible"
        >
            <!-- A2-VA-L1-2 — ONE condensing header: glass's. The scroll host is
                 glass's `.card-scroll-host`, an element INSIDE the plate (never
                 the plate: its feather mask would dissolve the plate's own
                 edge), and the header is glass `<CardHeader shrink>`, whose
                 real-box discrete condense (hysteresis threshold + sufficiency
                 gate, `[data-condensed]`) retires the local useHeaderCondense
                 fork and its sentinel. V-D1.r4: the host is a box at every
                 width. From `lg` the plate fits wherever the spectrum's give
                 (down to the aspect bar) covers the block, so nothing scrolls
                 and the header never condenses (glass's sufficiency gate);
                 on a shorter desktop block the plate scrolls its own body, as
                 below `lg` (the X-DS V6C-01 scroll truth, glass's `scrollTop`). -->
            <div class="card-scroll-host picker-scroll-host flex flex-col min-h-0 min-w-0 lg:flex-1">
            <!-- The header is a DISPLAY surface (space title + hero numbers →
                 Fraunces); horizontal padding rides `cqi` against the pane-slot
                 container, not viewport breakpoints (R.W3 Lane A / A4) — and is
                 symmetric now that the blob reservation lives on the title row
                 alone (S.W4-2 / S-19).
                 U-F9 — `picker-header` carries the ONE-LAW rhythm (Row A) + the
                 sticky whole-header contraction (Row B, T-61/§0.8, header.css);
                 `gap-y-1` retires into the `--picker-header-rhythm` token. -->
            <CardHeader
                shrink
                class="picker-header font-display m-0 pb-0 [--card-pad:0.75rem] z-10 w-full px-[clamp(0.75rem,4cqi,1.5rem)] min-w-0 overflow-visible flex flex-col items-start"
            >
                <!-- Title row = THE BEAD'S BAND (T.W4-5 · D8; t-contradictions
                     C1 order: the seat re-derives AGAINST the settled ×φ title
                     and the freed tuple). The blob's reservation is scoped
                     HERE and remains the ONE W20-locked seat formula (never a
                     measured nudge, never a hand px): padding-right and
                     min-height stay 0.76·fp while W29 changes only rendered
                     Blob paint. The routed witness must keep the READOUT
                     collision-free — the line-lock capacity keeps the full
                     header width by construction. Both bind in the scoped
                     block (.title-row). -->
                <div class="title-row w-full min-w-0">
                    <ColorSpaceSelector
                        :model-value="model.selectedColorSpace"
                        v-model:open="selectedColorSpaceOpen"
                        @update:model-value="
                            (colorSpace) =>
                                updateModel({ selectedColorSpace: colorSpace })
                        "
                    />
                </div>

                <ColorComponentDisplay
                    :color-components="colorComponents"
                    :formatted="currentColorComponentsFormatted"
                    :space="model.selectedColorSpace"
                    @commit="onComponentCommit"
                >
                    <!-- V-D1.r3 (delegate ruling R-1): on a short desktop
                         block the name yields its line; o1109, so does a name
                         longer than its line, whole, never ellipsed. The spectrum's
                         aspect bar (≤ 2.5) and the one-viewport law both
                         hold at 1366×768 only without that 33 px row, so the
                         name waits behind the colour's badge — a disc of the
                         colour itself on the readout's baseline — in glass's
                         popover: hover, keyboard focus or tap (the owner's
                         gloss rule). Same mount gate as the line (D-32). -->
                    <Popover
                        v-if="nameLineMounted && currentColorName && (nameYields || nameOverflows)"
                        :open="nameGlossOpen"
                        trigger="hover"
                        @update:open="setNameGloss"
                    >
                        <PopoverTrigger as-child>
                            <button
                                type="button"
                                class="picker-color-badge"
                                data-testid="picker-color-badge"
                                :aria-label="`Colour name: ${currentColorName}`"
                                :style="{ '--picker-color-badge-fill': cssColorOpaque }"
                                @focus="onBadgeFocus"
                                @blur="releaseNameGloss"
                                @pointerenter="glossDismissed = false"
                                @keydown.esc="dismissNameGloss"
                            ></button>
                        </PopoverTrigger>
                        <PopoverContent
                            side="bottom"
                            :side-offset="8"
                            class="picker-color-gloss-panel"
                            aria-label="Colour name"
                            @escape-key-down="dismissNameGloss"
                        >
                            <p
                                class="picker-color-gloss"
                                data-testid="picker-color-gloss"
                            >{{ currentColorName }}</p>
                        </PopoverContent>
                    </Popover>
                </ColorComponentDisplay>

                <!-- The colour's NAME (owner 2026-10-19), IFF it has one: a
                     CSS keyword or an approved name within ΔE_OK 0.02 of the
                     current colour (`named-color-snap.ts`). No name, an
                     empty line — the readout above is then the colour's only
                     text, and the line keeps its block (o1109, below).
                     X·§0hm D-32: the name is CLIENT-ONLY. The approved names
                     arrive by fetch at run time, which the build-time prerender
                     of `/` never has; the stage hydrates lazily (on idle), so
                     when the fetch landed first, the client's first render
                     asked for a <p> where the prerender holds a comment
                     ("Hydration completed but contains mismatches", 5/10 cold
                     loads at 6x CPU). The TEXT is gated on the plate's mount:
                     the server render and the hydrating render agree (an
                     empty line), and the name inks on the mount's own update. -->
                <!-- o1109 (owner 2026-11-09 17:18: "named colors should
                     NOT modify the height of the whole page"): the line is a
                     RESERVED one-line block. It renders from the server render
                     on, named or not, so a colour gaining, changing or losing
                     its name re-inks one line and never re-lays the header,
                     the plate, the scene or the document. The name is whole
                     or not shown: one longer than the line yields into the
                     colour's badge (nameOverflows), as on a short desktop
                     block, where header.css takes the line out instead. -->
                <p
                    ref="nameLine"
                    class="picker-color-name"
                    data-testid="picker-color-name"
                ><span
                        ref="nameText"
                        class="picker-color-name-text"
                        :data-yielded="nameOverflows || undefined"
                    >{{ nameLineMounted ? currentColorName : "" }}</span></p>
            </CardHeader>

            <!-- The content region is the CONTROLS zone — body voice, never a
                 blanket display face (the three-voice law, R.W3 Lane A / A1;
                 the channel-rail letters opt into `font-display` themselves). -->
            <!-- R.W3 Lane E / E1 — beat three of the orchestrated open: during
                 the opening breath only, `--stagger-base` pushes the channel
                 cascade after plate-land (beat one, below) + the field's
                 paint-in (beat two, SpectrumCanvas). Space-change re-fires of
                 `.stagger-children` see the var unset → 0ms, exactly as before. -->
            <CardContent
                class="z-1 flex flex-col w-full px-[clamp(0.75rem,4cqi,1.5rem)] pt-1.5 pb-[clamp(1rem,3.5cqi,1.25rem)] min-w-0 lg:flex-1 lg:min-h-0"
                :style="plateOpening ? { '--stagger-base': 'var(--overture-stagger-base)' } : undefined"
            >
                <div class="picker-body flex flex-col lg:min-h-0">
                    <SpectrumCanvas />
                    <ComponentSliders />
                </div>
            </CardContent>
            </div>
        </Card>

        <!-- T.W4-5 — THE SEAT (D8 · Q3 "Flush." · the T-30 centre-ward
             rider): the bead is a PAPERWEIGHT ON THE PLATE — wrapper flush
             to the card corner (--blob-seat: 0), the WHOLE composition
             seated INSIDE the card at every viewport by the containment
             identity (orbit-reach 0.49 ≤ 0.5 of the wrapper ⇒ no clip, no
             dock collision, no seam skewer, no About amputation — BY
             CONSTRUCTION; only the transparent 1.6× canvas overscan crosses
             the card edge, clipped by .app-layout). The R3 corner-break law
             (center-on-radius-origin + ≥25%-overflow arms + the <lg 8rem
             hand arm) is DEAD; ONE cqi formula sizes every band. The z law
             is the NAMED --z-ornament tier (Q3b: content-top, chrome above).
             Geometry: `.pane-shell`/`.hero-blob-anchor` below.

             T.W2-4 — THE EMERGE BEAT (B4): the blob EMERGES, never appears.
             `blobReady` stays the W3-2 IDLE deferral (work defers);
             `ornamentOpen` is the overture's B4 predicate — an early chunk
             WAITS for the beat, a late chunk emerges on resolution through
             the same pose (boot/overture.css `blob-emerge` — the sanctioned
             interim until P6 row-F lands). `@vue:mounted` stamps overture:b4. -->
        <HeroBlob
            v-if="blobReady && ornamentOpen"
            class="hero-blob-anchor"
            @vue:mounted="overture?.noteOrnamentEmerge()"
        />

        <!-- T21 (R.W4 Lane E): the mounted-but-display:none EditDrawer is
             DELETED — the edit UX lives in the dock; the commit/cancel state
             machine below stays (keyboard + dock consumers). -->
        <!-- A2-VA-L1-24: the instrument's overlay is a lazy chunk, fetched only
             under `debug=1`; it never rides the production picker bundle. -->
        <PointerDebugOverlay v-if="pointerDebug.state.enabled" />
    </div>
</template>

<script setup lang="ts">
import { Card, CardContent, CardHeader } from "@mkbabb/glass-ui/card";
import ColorSpaceSelector from "../shared/ui/ColorSpaceSelector.vue";
import ColorComponentDisplay from "./display/ColorComponentDisplay/ColorComponentDisplay.vue";
import {
    computed,
    defineAsyncComponent,
    inject,
    onActivated,
    onDeactivated,
    onMounted,
    onUnmounted,
    provide,
    ref,
    shallowRef,
    useTemplateRef,
    watch,
} from "vue";
import { useMagicKeys, useMediaQuery, useResizeObserver } from "@vueuse/core";
import { Popover, PopoverContent, PopoverTrigger } from "@mkbabb/glass-ui/popover";
import { useIdleReady } from "@mkbabb/glass-ui/dom";
import type { ColorModel, EditTarget } from "../color-session/color-model";
import { PICKER_CHANNELS, serializePickerColor } from "../color-session/picker-color";
import { readoutEntry, readoutHexEntry } from "./display/ColorComponentDisplay/readoutEntry";
import { formatCssCaption } from "../color-session/format-color";
import { COLOR_MODEL_KEY } from "../color-session/keys";
import type { ColorSceneTarget } from "../color-session/keys";
import { OVERTURE_KEY, inOpeningBreath } from "../app/composables/boot/useOverture";
import { VIEW_MANAGER_KEY } from "../shell/useViewManager";
import { COLOR_TARGET_PORT_KEY } from "../palettes";

import { usePointerDebug, POINTER_DEBUG_KEY } from "./debug/usePointerDebug";
import "./seat.css";
import "./header.css";

import { useClipboard } from "@mkbabb/glass-ui/dom";
import SpectrumCanvas from "./controls/SpectrumCanvas/SpectrumCanvas.vue";
import ComponentSliders from "./controls/ComponentSliders/ComponentSliders.vue";
const PointerDebugOverlay = defineAsyncComponent(
    () => import("./debug/PointerDebugOverlay.vue"),
);

const emit = defineEmits<{
    reset: [];
    "update:editTarget": [target: EditTarget | null];
}>();

// --- W3-2 (S.W3 · S-23 eager-shell deferral) ---
// HeroBlob wraps glass-ui's Blob — the WebGL2 metaball renderer + shaders +
// mood/pointer/satellite FSMs. That graph bundles into the demo's eager
// `index` chunk (ColorPicker is the SOLE eager importer of the blob
// COMPONENT surface). Loading it async splits the whole metaball graph out of
// the cold-load JS; `useIdleReady` (the glass-ui-first `scheduleAfterFirstPaint`
// idiom, `@mkbabb/glass-ui/dom`) then mounts it behind the first post-paint
// idle tick. The blob's footprint is reserved by construction (S.W4-2), so the
// deferred mount causes no layout shift.
const HeroBlob = defineAsyncComponent(() => import("./visual/HeroBlob.vue"));
const { ready: blobReady } = useIdleReady();

// T.W2-4 — the B4 consume: the overture's ornament beat (injected; a
// standalone/test mount without the App shell keeps the pre-overture
// behavior — open immediately).
const overture = inject(OVERTURE_KEY, null);
const ornamentOpen = computed(() => overture?.b4.value ?? true);

// --- Color model: inject the ONE pipeline (S.W2 · W2-1 transposition) ---
// The former `defineModel` + local `useColorModel` shallowRef copy are gone.
// App owns the model and provides the merged pipeline via COLOR_MODEL_KEY; the
// picker is a pure injected consumer. `model` is the App-owned ShallowRef, so
// writes land synchronously (no prop→emit round-trip → no read-after-write
// staleness). Descendant controls inject the same key from App's provide.
const colorModel = inject(COLOR_MODEL_KEY)!;
const { model } = colorModel;

const pointerDebug = usePointerDebug();
provide(POINTER_DEBUG_KEY, pointerDebug);

const viewManager = inject(VIEW_MANAGER_KEY)!;
const paletteManager = inject(COLOR_TARGET_PORT_KEY);

const {
    updateModel,
    cssColorOpaque,
    colorComponents,
    currentColorComponentsFormatted,
    currentColorName,
    formattedCurrentColor,
    canProposeName,
    savedColorStrings,
    parseColor,
    setCurrentColor,
    parseAndSetColor,
    parseAndSetColorDebounced,
    generateRandomColor,
    updateColorComponent,
    onPaletteAddColor,
    onPaletteApply,
    applyExternalColor,
} = colorModel;

// --- A committed readout figure (ColorComponentDisplay) ---
// The text is read in the figure's own display unit (`readoutEntry`): a
// percent channel stored as 0-1 reads 0-100, so "5" on OKLCh L is 5 %. Text
// that is not a value changes nothing; the figure then shows the last valid
// value again.

function onComponentCommit(text: string, component: string) {
    if (component === "hex") {
        const hex = readoutHexEntry(text);
        if (hex !== null) parseAndSetColor(hex);
        return;
    }
    const meta = PICKER_CHANNELS[model.value.color.space].find((m) => m.key === component);
    const value = meta ? readoutEntry(text, meta) : null;
    if (value !== null) updateColorComponent(value, component);
}

// --- Color space selector ---

// Outside-dismiss is handled natively by reka-ui's Select (a proper popover);
// no custom document listener — one against the trigger element would treat the
// portaled SelectContent as "outside" and close the dropdown on pointerdown
// before an option can be selected (the dead-control root).
const selectedColorSpaceOpen = ref(false);

// --- Keyboard shortcuts ---

const keys = useMagicKeys();

const handleKeydown = (e: KeyboardEvent) => {
    if (isEditing.value) {
        if (e.key === "Escape") {
            e.preventDefault();
            cancelEdit();
            return;
        }
        if (e.key === "Enter") {
            e.preventDefault();
            commitEdit();
            return;
        }
    }

    if (keys.cmd?.value && keys.k?.value) {
        e.preventDefault();
        selectedColorSpaceOpen.value = !selectedColorSpaceOpen.value;
    }
};

// --- Edit mode state machine ---

const editTarget = ref<EditTarget | null>(null);
const preEditModel = shallowRef<ColorModel | null>(null);
const isEditing = computed(() => editTarget.value !== null);

// Emit edit target changes to parent
watch(editTarget, (et) => emit("update:editTarget", et));

function setEditTarget(target: EditTarget | null) {
    editTarget.value = target;
}

function onStartEdit(target: EditTarget) {
    // Snapshot: updateModel() replaces model.value wholesale, so holding
    // the reference is a valid pre-edit snapshot (no in-place mutation).
    preEditModel.value = model.value;
    const parsed = parseColor(target.originalCss);
    setCurrentColor(parsed, model.value.selectedColorSpace);
    setTimeout(() => setEditTarget(target), 120);
}

function commitEdit() {
    if (!editTarget.value || !paletteManager) return;
    const newCss = serializePickerColor(model.value.color);
    paletteManager.commitColorEdit(
        editTarget.value.paletteId,
        editTarget.value.colorIndex,
        newCss,
    );
    setEditTarget(null);
    preEditModel.value = null;
}

function cancelEdit() {
    if (preEditModel.value) {
        model.value = preEditModel.value;
    }
    setEditTarget(null);
    preEditModel.value = null;
}

// --- The color scene's dock target (exposed, not provided — the dock is a
//     sibling). X-W4 · CC-043: this replaces `ActionBarContext`, whose three
//     dead members went with it — `cssColorOpaque` and `formattedCurrentColor`
//     were never read by the bar (it takes the SAFE_ACCENT ink and the input
//     sub-layer reads the pipeline itself), and `colorModel` was re-provided
//     under a key App.vue already provides with the SAME object. ---

const paletteActive = computed(
    () => viewManager.currentView.value !== "picker" || isEditing.value,
);

// Glass's scope-owned clipboard status (the app's copy idiom): the seat
// confirms for a beat and clears itself, no local timer.
const { status: copyStatus, copy: copyColor } = useClipboard({ resetMs: 1200 });

const sceneActionTarget: ColorSceneTarget = {
    isEditing,
    canProposeName,
    paletteActive,
    reset: () => emit("reset"),
    copy: () => {
        // O-1109: the clipboard takes the text the field shows, not the
        // address's twelve-decimal spelling.
        const text = formatCssCaption(formattedCurrentColor.value);
        updateModel({ inputColor: text });
        void copyColor(text);
    },
    copied: computed(() => copyStatus.value === "success"),
    random: () => setCurrentColor(generateRandomColor(model.value.selectedColorSpace)),
};

const isTransitioning = ref(false);
defineExpose({
    isEditing,
    isTransitioning,
    editTarget,
    commitEdit,
    cancelEdit,
    onPaletteApply,
    onPaletteAddColor,
    parseColor,
    setCurrentColor,
    applyExternalColor,
    onStartEdit,
    sceneActionTarget,
});

// --- Model watchers ---

/* X-W6.f · X:CSS-1 (f9) — THE SPACE-SWITCH WATCHER IS DELETED.
 *
 * A watcher here owned half of a command that belongs to the control: the
 * selector emitted a bare space, this component noticed the model had changed
 * and converted the live colour into it. Two halves, two files, and About — which
 * hosts the same selector — converted only because this picker happened to be
 * mounted beside it. The switch is now one act inside `ColorSpaceSelector.vue`,
 * which calls the pipeline's own `updateToColorSpace`.
 *
 * Nothing else regresses, because no other writer of `selectedColorSpace` needed
 * this watcher: `setCurrentColor`, `parseAndSetColor`, the URL sync and boot
 * hydration each write the CONVERTED colour and the space in the same patch, so
 * the watcher's conversion was an idempotent no-op on every one of those paths.
 */
watch(
    () => model.value.inputColor,
    (newVal, oldVal) => {
        if (newVal === oldVal) return;
        parseAndSetColor(newVal);
    },
    { immediate: true },
);

// --- The orchestrated open (R.W3 Lane E / E1; retimed S.W3-5; X.W12.b) ---
// One breath, three beats, SEQUENCED on the overture's glass-token clock:
// plate-land (`--overture-beat`, 0.45 s times the tempo, the cartoon
// shadow casting in) → field paint-in (SpectrumCanvas) → the channel stagger,
// whose base is `--overture-stagger-base` (overture.css): it starts when the
// plate has LANDED, so the rows never rise inside a plate that is still
// travelling (X.W12.b census, before: stagger-child-in at +220ms ran inside
// the shell's landing transform — two travels stacked on one surface). The
// flag drops when the cascade's own animations finish (no wall-clock guess
// that could cut a late row's delay mid-run), so space-change stagger re-fires
// run undelayed.
const plateOpening = ref(inOpeningBreath());
const paneShell = useTemplateRef<HTMLElement>("paneShell");

// X.W12.b (OA-25 — a pane enter runs ONCE, on one owner): the opening beats
// (plate-land, field paint-in, blob-emerge — overture.css / SpectrumCanvas)
// belong to the pane's FIRST arrival. A KeepAlive return re-inserts the same
// elements, and the browser restarts every CSS animation on a re-inserted
// element, so each return re-ran the whole boot breath INSIDE the pane-swap
// travel (census, before: plate-land, field-paint-in, stagger-child-in and
// blob-emerge all re-fired in the gradient→picker window beneath the shell's
// vj-enter). `data-arrival` keeps those beats off a return; the swap family
// alone moves a returning pane.
// C-18: only the boot's arrival plays the in-card beats (`boot`). A pane that
// first mounts after a view change (`first`) arrives whole: its field and
// rows are there when the card lands, and only the blob emerges (its chunk
// lands later, and it must not pop in).
const arrival = ref<"boot" | "first" | "return">(inOpeningBreath() ? "boot" : "first");
onDeactivated(() => {
    arrival.value = "return";
});

// --- Lifecycle ---

// X·§0hm D-32 — the name's text inks from the mount on (template note).
const nameLineMounted = ref(false);

// V-D1.r3 (R-1) — the name yields its line on a short desktop block: from lg
// the picker fits the viewport (X.W12.c), and below 820 px of block the line
// costs the spectrum its ≤ 2.5 aspect. Below lg the plate scrolls its own body
// (D-19), so neither law is in tension and the line stands.
const nameYields = useMediaQuery("(min-width: 1024px) and (max-height: 819.98px)");
// o1109 — the reserved line holds a name only whole: one wider than the line
// (an approved name runs to 50 characters) yields into the badge. The text is
// measured where it stands, on layout boxes (a pane's travel transform never
// enters the reading); it keeps its box while yielded, so the reading stays
// live. It is read when either box resizes (the pane, a font landing), after
// the name changes, and on a KeepAlive return (a name that changed while the
// pane was away may resize nothing on the return). While the line is out of
// the layout (condensed, or the short-block yield) the last reading stands.
const nameLine = useTemplateRef<HTMLElement>("nameLine");
const nameText = useTemplateRef<HTMLElement>("nameText");
const nameOverflows = ref(false);
function measureName() {
    const line = nameLine.value;
    if (!line?.clientWidth) return;
    nameOverflows.value = line.scrollWidth > line.clientWidth;
}
useResizeObserver([nameLine, nameText], measureName);
watch(currentColorName, measureName, { flush: "post" });
onActivated(measureName);
const nameGlossOpen = ref(false);
// V-D1.r4 (WCAG 1.4.13, dismissible): Escape closes the gloss and it stays
// closed until the badge is engaged anew (a fresh focus or pointer entry).
// The hover arm (reka's HoverCard) also opens on focus, after its open delay,
// and its dismissal does not cancel that pending open: an Escape inside the
// delay was undone 250 ms later (prod ×2). The dismissal is the picker's
// state, so a late open from the arm is refused here.
let glossDismissed = false;

function setNameGloss(open: boolean) {
    if (open && glossDismissed) return;
    nameGlossOpen.value = open;
}

function dismissNameGloss() {
    glossDismissed = true;
    nameGlossOpen.value = false;
}

function releaseNameGloss() {
    glossDismissed = false;
    nameGlossOpen.value = false;
}

/** Keyboard focus opens the gloss; a tap's focus is left to the tap (the
 *  coarse arm toggles on click, and opening here first would close it). */
function onBadgeFocus(event: FocusEvent) {
    glossDismissed = false;
    if ((event.target as HTMLElement).matches(":focus-visible")) nameGlossOpen.value = true;
}

onMounted(() => {
    nameLineMounted.value = true;
    window.addEventListener("keydown", handleKeydown);
    requestAnimationFrame(() => {
        const cascade = Array.from(
            paneShell.value?.querySelectorAll(".stagger-children > *") ?? [],
        ).flatMap((el) => el.getAnimations());
        void Promise.allSettled(cascade.map((a) => a.finished)).then(() => {
            plateOpening.value = false;
        });
    });
});

onUnmounted(() => {
    window.removeEventListener("keydown", handleKeydown);
    if (parseAndSetColorDebounced.cancel) parseAndSetColorDebounced.cancel();
});
</script>

<style scoped>
@reference "../styles/foundation.css";

.pane-shell {
    /* W3-4 (S.W3): the `margin` layout-property transition is DELETED — margin
       morphs forced a reflow every frame of the swap. Transform only now.
       T.W5-R11 (T-14 / D7): the nudge is a SPATIAL travel. It rode the press
       curve (`--transition-liquid-spatial`) over the present clock; since
       glass 11.1.2 each spring runs to its end, so the press curve over that
       clock ran 1.41 times as fast as it did. It now takes the present
       clock's 11.1.1 length, 0.20 s times the tempo, on `--ease-standard`,
       within 0.14 of its old path (glass's dock-frames note).
       X.W12.b: this rule (0,2,0 scoped) outranked the overture's former
       `.overture-appear-active` TRANSITION (0,1,0), so the boot landing ran
       here — 350ms smooth, no stagger delay — instead of on the overture's
       clock (census, before: `div.pane-shell transition(transform) 0+350`).
       The landing is now a keyframe (overture.css), which a transition can
       neither outrank nor be triggered by; the slot's vj-enter region rules
       own every swap.
       Law R-1: the travel is declared under no-preference only (glass's guard
       no longer stills an unlayered transition under reduce, glass 11.1.1). */
}
@media (prefers-reduced-motion: no-preference) {
    .pane-shell {
        transition: transform calc(var(--duration-fast) * var(--motion-tempo)) var(--ease-standard);
    }
}

/* X·§0hr.2 (4) D-19 — IN A SHORT LANDSCAPE THE PLATE IS BOUNDED BY THE SCENE
 * BAND. In 844×390 the 513 px picker stood in a 297 px band and the sliders
 * sat at 558, below the fold; the bound is the layout scale's own block
 * measure, `--scene-band-block` (shell.css: the stable viewport less the dock
 * band and the shell's block paddings).
 * UPRIGHT THE PLATE IS ITS CONTENT'S HEIGHT, and the card never scrolls
 * itself (the picker on a phone "should just be sized"). The band is built on
 * `svh`, the viewport with the browser's bars shown, so on a real iPhone the
 * cap bound in portrait too: the card scrolled inside the page by 5 px
 * (390×664) to 114 px (375×548), and its header condensed under the page's
 * own scroll. Where the picker is taller than the band, the page scrolls
 * those pixels. From lg the grid bounds the plate, and the host scrolls
 * whatever the spectrum's give cannot absorb (V-D1.r4). */
@variant max-lg {
    @media (orientation: landscape) {
        .picker-plate {
            max-block-size: var(--scene-band-block);
        }
    }
}

/* T.W4-5 — THE SEAT lives in the colocated grammar sheet (./seat.css —
 * imported in <script setup>; the W2-close overture.css precedent: every
 * seat selector is unique to THIS template, so the global rules bind
 * identically to the former scoped ones; PP-8 cap seam). */

/* T.W2 beat grammar — the B4 EMERGE POSE (`blob-emerge` on
 * `.hero-blob-anchor`, no-pop law) and the B1 plate SHADOW CAST-IN
 * (`plate-land` on `.pane-shell > :first-child`, the LCP reveal-only law)
 * live in the boot-colocated overture grammar sheet
 * (demo/app/composables/boot/overture.css). Both selectors are
 * unique to THIS template, so the global rules bind identically to the
 * former scoped ones (moved at the W2-close PP-8 cap cure). */
</style>
