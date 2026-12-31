<template>
    <div
        ref="rootEl"
        class="palette-card group rounded-card border border-card-edge bg-well cursor-pointer focus-ring"
        :data-layout="layout"
        :data-selected="expanded ? '' : undefined"
        :data-weighted-strip="weightedStrip ? '' : undefined"
        role="article"
        tabindex="0"
        :aria-label="`Palette: ${palette.name}${palette.tier === 'featured' ? ', Featured' : ''}`"
        :aria-current="expanded ? 'true' : undefined"
        v-bind="pressHandlers"
        :style="press.pressStyle.value"
        @click="$emit('click')"
        @keydown.enter.self.prevent="$emit('click')"
        @keydown.space.self.prevent="$emit('click')"
    >
        <!-- X-DS pass 1 (V1-02): the card casts NOTHING. It is a fixture seated
             inside a pane plate, and the plate already casts the pane's one
             stamp; glass's stepped `.shadow-cartoon-md` rung also fell down-left
             against that stamp's down-right. The card is its tone step and its
             hairline (G11's root-only half stands: no `.cartoon-cast` child). -->
        <PaletteSpecimen
            :palette="palette"
            :layout="layout"
            :name-yielded="renaming"
            :strip-described="weightedStrip"
        />

        <!-- Drag handle. T.W6.5 row 8 (F-4 sweep): the muted token is the
             de-emphasis rung. -->
        <GripVertical
            v-if="draggable"
            class="palette-card__grip drag-handle w-4 h-4 text-muted-foreground shrink-0 cursor-grab active:cursor-grabbing"
        />

        <!-- Tag chips (+N) and the vote control — the card's, not the specimen's. -->
        <PaletteCardMeta :palette="palette" @vote="emit('vote', $event)" />

        <!-- A2-VA-L1-12: the card's detail band is a glass Collapsible — the
             app's one disclosure (the 104-line JS height-morph composable is
             gone; glass's disclosure content owns the morph). The root is
             `display: contents`, so the menu cell (which seats the trigger)
             and the detail band stay the card grid's own cells. The host owns
             `expanded` (selection); the trigger asks it to toggle. -->
        <Collapsible class="contents" :open="detailOpen" @update:open="$emit('click')">
        <!-- Dropdown menu -->
        <div class="palette-card__menu flex items-center gap-1" @click.stop>
            <CollapsibleTrigger v-if="collapsible" as-child>
                <Button
                    icon-only
                    emphasis="quiet"
                    size="xs"
                    :aria-label="`Colors of ${palette.name}`"
                    class="palette-card__disclose shrink-0"
                >
                    <ChevronDown
                        class="palette-card__chevron w-4 h-4 text-muted-foreground"
                        aria-hidden="true"
                    />
                </Button>
            </CollapsibleTrigger>
            <PaletteCardMenu
                :palette="palette"
                :palette-kind="kind"
                :menu-open="menuOpen"
                :is-owned="isOwned"
                :is-admin="isAdmin"
                @update-open="menuOpen = $event"
                @action="handleMenuAction"
            >
                <template #trigger>
                    <!-- S.W5-4: the glass-ui atom; the sm square cures the
                         ~24px touch target. X-DS V6C-03: the quiet rung, as
                         every overflow trigger (UserSortMenu) — no plate. -->
                    <Button
                        icon-only
                        emphasis="quiet"
                        size="xs"
                        :aria-label="`Palette menu for ${palette.name}`"
                        class="shrink-0"
                        @focus="onMenuFocusReturned"
                    >
                        <MoreHorizontal class="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                    </Button>
                </template>
            </PaletteCardMenu>
        </div>

        <!-- The detail band: rename, feedback, and the expandable swatches. -->
        <div class="palette-card__detail">

        <!-- Inline rename input — morph family with a height morph (the row
             unfurls in place; geometry vars on .rename-morph below). -->
        <Transition name="vj-morph">
            <PaletteNameInput
                v-if="renaming"
                commit
                class="rename-morph px-3 pb-2.5 pt-1 max-w-sm"
                :model-value="palette.name"
                @submit="onRenameSubmit"
                @cancel="renaming = false"
            />
        </Transition>

        <!-- Action feedback. UIA-V-107: each verdict is its own chip (keyed by
             `feedbackSeq`), so its dismissal clock starts with it — the first
             verdict's timer used to kill a second one 1.7 s in. An error holds
             until the next verdict replaces it. -->
        <ActionFeedback
            :key="feedbackSeq"
            :message="feedbackMessage"
            :variant="feedbackVariant"
            :visible="feedbackVisible"
            :auto-dismiss-ms="feedbackVariant === 'error' ? 0 : 2500"
            @update:visible="feedbackVisible = $event"
        />

        <!-- Expandable detail: color swatches. A host that pins the band open
             (Extract) seats it without a disclosure. A closed card seats none:
             the band mounts when the card is first opened. -->
        <component
            :is="collapsible ? CollapsibleContent : 'div'"
            v-if="detailSeated"
            @animationend="onDetailSettled"
        >
            <PaletteCardSwatches
                :colors="palette.colors"
                :is-local="palette.isLocal"
                :display-slug="showSlug ? displaySlug : undefined"
                :slug-is-author="palette.userSlug != null"
                :open-popover-index="openPopoverIndex"
                :swatch-size="swatchSize"
                @popover-open="onPopoverOpenChange"
                @popover-add="onPopoverAdd"
                @popover-edit="onPopoverEdit"
                @popover-copy="onPopoverCopy"
                @copy-slug="(slug) => copyWithVerdict(slug, slug)"
            />
        </component>
        </div><!-- /detail band -->
        </Collapsible>
    </div>
</template>

<script setup lang="ts">
/*
 * X.W7.d2 (COHESION §0bk.1 · W7.md §5.d) — the SELECTED-ENTITY INSPECTOR.
 * The props-only `PaletteSpecimen` (strip + name + counts) renders the
 * palette's truth; this host owns the entity's verbs — rename, menu,
 * feedback, versions, tags, export, publication, vote, feature and
 * delete — and the one rail their verdicts render on. When its palette
 * is the selected entity (`expanded`), the same verbs are registered as
 * the dock's `palette` scene on X-W4's typed `SceneActionSet`.
 *
 * W5-a11y: role="article" provides a landmark for each palette; button
 * semantics are omitted because inner interactive controls must be
 * reachable. The root is the `palette-card` inline-size container the
 * meta cluster's declared collapse priority reads (A-20's ruled
 * consumer interim).
 * X.W12U.s2 · UIA-V-31: the card is selectable by keyboard — it is a
 * tab stop wearing the glass focus ring, Enter/Space on the card itself
 * selects it (its inner controls keep their own keys and tab stops), and
 * the selection is exposed as `aria-current`.
 *
 * SS8-0404 (PCG U-7): this note lived as a leading <template> comment, which
 * the dev compiler keeps as a sibling root, so the card mounted as a fragment
 * (a text anchor before the article) under the grid's Sortable `insertNodeAt`.
 * The template opens on its element and the note lives here, as ES-2 did for
 * PaletteCardSkeleton.
 */
import {
    computed,
    inject,
    nextTick,
    onActivated,
    onDeactivated,
    onScopeDispose,
    ref,
    useTemplateRef,
    watch,
} from "vue";
import { Button } from "@mkbabb/glass-ui/button";
import { ChevronDown, MoreHorizontal, GripVertical } from "@lucide/vue";
import type { Palette, PaletteColor } from "../types";
import { getPaletteKind, type PaletteKind } from "../utils";
import { writeClipboard } from "@mkbabb/glass-ui/dom";
import { useLiquidPress } from "@mkbabb/glass-ui/motion";
import {
    SELECTED_ENTITY_KEY,
    type PaletteSceneTarget,
    type PaletteSceneVerb,
    type SceneCommand,
} from "../../color-session/keys";
import { usePaletteExport } from "../export/usePaletteExport";
import { usePopupMutex } from "../../shared/usePopupMutex";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@mkbabb/glass-ui/collapsible";
import PaletteSpecimen from "../../shared/ui/PaletteSpecimen.vue";
import type { SwatchSize } from "../../shared/ui/SwatchButton.vue";
import PaletteCardMenu from "./PaletteCardMenu.vue";
import PaletteCardMeta from "./PaletteCardMeta.vue";
import PaletteCardSwatches from "./PaletteCardSwatches.vue";
import PaletteNameInput from "../../shared/ui/PaletteNameInput.vue";
import ActionFeedback from "../../shared/ui/ActionFeedback.vue";
import { formatCssCaption } from "../../color-session/format-color";

const props = withDefaults(
    defineProps<{
        palette: Palette;
        /** The SELECTED entity: its detail band is open and its verbs are the dock's set. */
        expanded?: boolean | undefined;
        isOwned?: boolean | undefined;
        isAdmin?: boolean | undefined;
        showSlug?: boolean | undefined;
        draggable?: boolean | undefined;
        /** "default" = strip on top; "aside" = vertical strip on left */
        layout?: "default" | "aside" | undefined;
        /** The swatch size token (SwatchButton; default `md`). */
        swatchSize?: SwatchSize | undefined;
        /** The detail band is a disclosure the card toggles; a host that pins
         *  it open (`expanded` always true) passes false — no trigger. */
        collapsible?: boolean | undefined;
        /** color-40 O-1: the strip is WEIGHTED (each colour's share of a
         *  source, Extract's) and says what the swatches do not, so it stays
         *  while the card is open, and each band names its share and value. */
        weightedStrip?: boolean | undefined;
    }>(),
    { layout: "default", swatchSize: "md", collapsible: true, weightedStrip: false },
);

/**
 * The entity's mutations. The HOST owns the port each one reaches (and the
 * dialogs some of them open); the inspector owns the one place they are
 * taken from — its menu, its meta row and the dock's `palette` scene all
 * dispatch the same emit — and the one rail their verdicts render on
 * (`showFeedback`, the `role="status"` `ActionFeedback`). Export and copy are
 * not mutations: the inspector performs them itself and renders their result.
 */
const emit = defineEmits<{
    click: [];
    delete: [palette: Palette];
    publish: [palette: Palette];
    save: [palette: Palette];
    vote: [palette: Palette];
    rename: [palette: Palette, newName: string];
    editColor: [palette: Palette, colorIndex: number, css: string];
    addColor: [css: string];
    feature: [palette: Palette];
    adminDelete: [palette: Palette];
    /** Q1 (S.W5): the visibility flip. */
    setVisibility: [palette: Palette, visibility: "public" | "private"];
    fork: [palette: Palette];
    versions: [palette: Palette];
    flag: [palette: Palette];
    editTags: [palette: Palette];
}>();

const kind = computed<PaletteKind>(() => getPaletteKind(props.palette));
const displaySlug = computed(() => props.palette.userSlug ?? props.palette.slug);

const renaming = ref(false);
const feedbackMessage = ref("");
const feedbackVariant = ref<"success" | "error">("success");
const feedbackVisible = ref(false);
const feedbackSeq = ref(0);

function showFeedback(message: string, variant: "success" | "error") {
    feedbackSeq.value += 1;
    feedbackMessage.value = message;
    feedbackVariant.value = variant;
    feedbackVisible.value = true;
}

// UIA-V-28 · A2-VA-X-4: the card's own box, for a host that places an overlay
// against it (the tag editor). The template's leading comment makes the root a
// fragment in dev, so the public `$el` is not this element.
const rootEl = useTemplateRef<HTMLElement>("rootEl");
defineExpose({ showFeedback, rootEl });

// A2-VA-L1-16: the swatch row's one-open popover — the app's one keyed mutex,
// keyed by swatch index; hover cards swap in the same tick.
const {
    current: openPopoverIndex,
    setOpen: setPopoverOpen,
    close: closePopover,
} = usePopupMutex<number>({ handOff: "at-once" });
const onPopoverOpenChange = (open: boolean, index: number) => setPopoverOpen(index, open);

const menuOpen = ref(false);

// T.W5-R4 — the producer press drive (the shared `press` spring clock, card
// amplitude): its uniform shrink `scale` is the press the card shows; CSS
// :active squash stays the no-JS floor. PRM-instant by construction.
const press = useLiquidPress({
    shrinkDepth: 0.02,
    maxStretch: 1.03,
});
// SS8-0346/0350 (PC-20): the card's keyboard press is the card's own key, as
// its Enter/Space selection is (`.self`). Space typed into the rename input
// or pressed on an inner control is that control's — it never squashes the card.
// color-40 O-5 (his FORTIETH order: "clicking the three dots should not squish
// the entire container"): the pointer press is the card's own too. A press
// that starts on an inner control (the menu trigger, a swatch, the slug's copy,
// the vote, a field) is that control's, which answers with its own press;
// glass's handler takes any pointerdown that bubbles to it, so holding the
// menu trigger squashed the whole card (1.0275 x 0.9346, 784 to 806 px wide).
const INNER_CONTROL = "button, a, input, select, textarea, [role='button'], [role='menuitem'], [contenteditable]";
const pressHandlers = {
    ...press.handlers,
    onPointerdown: (e?: PointerEvent) => {
        const host = e?.currentTarget as Element | null | undefined;
        const inner = (e?.target as Element | null | undefined)?.closest?.(INNER_CONTROL);
        if (inner && host && inner !== host && host.contains(inner)) return;
        press.handlers.onPointerdown(e);
    },
    onKeydown: (e: KeyboardEvent) => {
        if (e.target === e.currentTarget) press.handlers.onKeydown(e);
    },
};

// reka measures a disclosure's content as it mounts, open or not: a wall of
// fifty closed cards forced fifty layouts for bands nobody had opened. The band
// is seated when the card first opens, closed for one tick, so it unfolds from
// the state every later opening unfolds from.
const detailSeated = ref(props.expanded === true);
const detailOpen = ref(props.expanded === true);

// The band's popover never outlives its band; an opened band settles into view.
watch(
    () => props.expanded === true,
    async (open) => {
        if (!open) closePopover();
        if (open && !detailSeated.value) {
            detailSeated.value = true;
            await nextTick();
        }
        detailOpen.value = props.expanded === true;
        if (!props.collapsible) detailSeated.value = detailOpen.value;
    },
);
function onDetailSettled(ev: AnimationEvent) {
    const el = ev.currentTarget as HTMLElement;
    if (ev.target === el && el.dataset.state === "open") {
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
}

function startRenaming() {
    menuOpen.value = false;
    renaming.value = true;
}

function onRenameSubmit(newName: string) {
    emit("rename", props.palette, newName);
    renaming.value = false;
}

// ── Export: performed here, its `failure` rendered here (G7 host) ─────────
//
// `usePaletteExport` resolves every failure — a capture refusal, the PNG
// serializer's contract failure, an unknown format, a thrown platform error —
// into `failure`; the inspector renders it on its own rail, so an export can
// no longer fail anywhere the user cannot see.
const { onExport: exportPalette, failure: exportFailure } = usePaletteExport();

async function exportAs(format: string): Promise<void> {
    const outcome = await exportPalette(props.palette, format);
    if (outcome.ok) showFeedback(`Exported ${outcome.filename}`, "success");
}

watch(exportFailure, (failed) => {
    if (failed !== null) showFeedback(failed.message, "error");
});

const isPublic = computed(() => props.palette.visibility !== "private");

/**
 * The tag editor is a NON-modal popover. Opened synchronously from a menu item,
 * it raced the closing menu's focus return to this trigger and was dismissed
 * as an outside focus — the Edit Tags act intermittently never began
 * (measured: 1 of 3 runs, `w7-inspector-rows › tag`). The menu always hands
 * focus back to its trigger when it closes, so the verb dispatches on THAT
 * event: the popover opens after the menu has finished closing, every time.
 */
let afterMenu: (() => void) | null = null;
function afterMenuFocusReturns(act: () => void): void {
    afterMenu = act;
}
function onMenuFocusReturned(): void {
    const act = afterMenu;
    afterMenu = null;
    act?.();
}

function handleMenuAction(action: string) {
    // `rename` opens an inline input — keep the menu open visually until the
    // input takes focus; all other actions close the menu immediately.
    const actions: Record<string, () => void> = {
        copyAll: () => void copyWithVerdict(props.palette.colors.map((c) => c.css).join(", "), "colors"),
        publish: () => emit("publish", props.palette),
        delete: () => emit("delete", props.palette),
        save: () => emit("save", props.palette),
        rename: () => startRenaming(),
        feature: () => emit("feature", props.palette),
        adminDelete: () => emit("adminDelete", props.palette),
        makePublic: () => emit("setVisibility", props.palette, "public"),
        makePrivate: () => emit("setVisibility", props.palette, "private"),
        fork: () => emit("fork", props.palette),
        versions: () => emit("versions", props.palette),
        // SS8-0309: opened while focus sat on the dying menu item, the report
        // dialog remembered that item and every close landed on <body>; opened
        // once focus is back on this trigger, it gives focus back to the trigger.
        flag: () => afterMenuFocusReturns(() => emit("flag", props.palette)),
        editTags: () => afterMenuFocusReturns(() => emit("editTags", props.palette)),
        exportJSON: () => void exportAs("json"),
        exportCSS: () => void exportAs("css"),
        exportTailwind: () => void exportAs("tailwind"),
        exportSVG: () => void exportAs("svg"),
        exportPNG: () => void exportAs("png"),
    };

    const fn = actions[action];
    if (!fn) return;
    if (action !== "rename") menuOpen.value = false;
    fn();
}

// ── The selected entity's verbs, on X-W4's typed `SceneActionSet` ─────────
//
// The gating is the menu's own (`PaletteCardMenu`), stated once for the dock:
// a verb this entity does not offer is ABSENT from the target, so the dock
// never shows a dead seat for it.
function offeredCommands(): { [V in PaletteSceneVerb]?: SceneCommand } {
    const p = props.palette;
    const k = kind.value;
    const owned = props.isOwned === true;
    const remote = k === "remote";
    const commands: { [V in PaletteSceneVerb]?: SceneCommand } = {
        export: () => exportAs("json"),
    };
    // UIA-V-110: an owned remote palette is not offered Save (the menu's gate).
    if (k === "temporary" || (remote && !owned)) commands.save = () => emit("save", p);
    if (k === "saved") commands.publish = () => emit("publish", p);
    if (!remote || owned) commands.rename = () => startRenaming();
    if (remote && owned) {
        commands.tags = () => emit("editTags", p);
        commands.visibility = () =>
            emit("setVisibility", p, isPublic.value ? "private" : "public");
    }
    if (remote) commands.fork = () => emit("fork", p);
    if (!p.isLocal) commands.vote = () => emit("vote", p);
    if (!p.isLocal && (p.versionCount ?? 0) > 1) {
        commands.versions = () => emit("versions", p);
    }
    if (k === "saved" || (remote && owned)) commands.delete = () => emit("delete", p);
    return commands;
}

const sceneTarget = computed<PaletteSceneTarget>(() => ({
    name: props.palette.name,
    isPublic: isPublic.value,
    voted: props.palette.voted === true,
    commands: offeredCommands(),
}));

// The registry is the shell's (provided beside the dock's action-set
// builder). Outside the shell — a mounted test, the n-fixture harness —
// there is no dock, so there is nothing to register with.
const selectedEntities = inject(SELECTED_ENTITY_KEY, null);
const active = ref(true);
onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; });

let registered: PaletteSceneTarget | null = null;
function unregister(): void {
    if (selectedEntities === null || registered === null) return;
    const mine = registered;
    registered = null;
    selectedEntities.value = selectedEntities.value.filter((t) => t !== mine);
}

watch(
    () => (props.expanded === true && active.value ? sceneTarget.value : null),
    (next) => {
        if (selectedEntities === null) return;
        const others = selectedEntities.value.filter((t) => t !== registered);
        registered = next;
        selectedEntities.value = next === null ? others : [...others, next];
    },
    { immediate: true },
);
onScopeDispose(unregister);

function onPopoverAdd(css: string) {
    closePopover();
    emit("addColor", css);
}

function onPopoverEdit(color: PaletteColor, index: number) {
    closePopover();
    emit("editColor", props.palette, index, color.css);
}

function onPopoverCopy(css: string) {
    closePopover();
    void copyWithVerdict(css, formatCssCaption(css));
}

/**
 * X.W7.c (fold N-11 · PC-21 ≡ PS-23 ≡ PS-32): every copy verb on the
 * inspector (all colours, one colour, the slug) routes here, and the
 * producer's discriminated `CopyResult` reaches the rail (`ActionFeedback`)
 * — never discarded.
 */
async function copyWithVerdict(text: string, what: string): Promise<void> {
    const result = await writeClipboard(text);
    if (result.ok) showFeedback(`Copied ${what}`, "success");
    else showFeedback(`Could not copy ${what}`, "error");
}
</script>


<style scoped>
@reference "../../styles/foundation.css";

/* X.W7.c — the inspector ROOT owns its geometry, its cast and its hover register
 * (root-styling law: no consumer passes a shadow or hover override).
 *
 * Layout: a grid whose areas the specimen's strip + head (`display: contents`)
 * and the card's own grip / meta / menu / detail fill — one visual row, two
 * owners. The root is also the `palette-card` inline-size container: the
 * card's width never follows its content (G9), and the meta cluster's
 * declared collapse priority reads it. */
.palette-card {
    position: relative;
    isolation: isolate;
    container: palette-card / inline-size;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto auto;
    grid-template-areas:
        "strip strip strip strip strip"
        "grip head meta vote menu"
        "detail detail detail detail detail";
    align-items: center;
    transition:
        translate var(--duration-fast) var(--ease-out),
        border-color var(--duration-fast) var(--ease-standard);
    /* The strip sits INSIDE the card's 1px hairline: its corners take the
     * inner radius, so no band pokes past the rounded silhouette (OM-11/OM-12). */
    --specimen-radius: calc(var(--radius-card) - 1px);
}
.palette-card[data-layout="aside"] {
    grid-template-columns: auto auto minmax(0, 1fr) auto auto auto;
    grid-template-rows: auto 1fr;
    grid-template-areas:
        "strip grip head meta vote menu"
        "strip detail detail detail detail detail";
}
.palette-card__grip {
    grid-area: grip;
    margin-inline: 0.75rem -0.25rem;
}
/* X·§0hm D-24 — the card's two actions sit on glass's `xs` rung: the coarse
 * floor (44 px, `--touch-target`) on a phone, 28 px on a fine pointer. On
 * `sm` the coarse rung is 54 px, so the pair and its margins spent 132 of a
 * 332 px card at 390 and the name truncated beside their empty padding. */
.palette-card__menu {
    grid-area: menu;
    margin-inline: 0.5rem 0.75rem;
}
/* The disclosure trigger's chevron turns with the band (glass stamps
 * `data-state` on the trigger). */
[data-state="open"] > .palette-card__chevron {
    rotate: 180deg;
}
@media (prefers-reduced-motion: no-preference) {
    .palette-card__chevron {
        transition: rotate var(--duration-fast) var(--ease-standard);
    }
}

.palette-card__detail {
    grid-area: detail;
    min-inline-size: 0;
}

/* X-DS pass 6 (V6C-06) · pass 9 (P9R-03): each colour appears once per
 * state. Expanded, the editable swatch row below carries the colours, so the
 * specimen strip collapses to nothing (block-size 0, so the fold still
 * transitions). The 0.25rem remnant it used to keep could not take its 1rem
 * start radii and ran square over the card's curved corners, a rule laid on
 * the card. The aside layout's vertical strip is the card's spine and
 * stays.
 * The one exception (color-40 O-1, his FORTIETH order: "a palette overview
 * view (like in my palettes) and an individual palette view, like extant"):
 * a WEIGHTED strip (Extract's, `weightedStrip`) says what the swatches do not,
 * each colour's share of the image, so on that card the strip stays above the
 * name row and the swatches. My Palettes and Browse keep V6C-06. */
.palette-card :deep([data-color-strip][data-orientation="horizontal"]) {
    transition: block-size var(--duration-normal) var(--ease-standard);
}
.palette-card[data-selected]:not([data-layout="aside"], [data-weighted-strip]) :deep([data-color-strip][data-orientation="horizontal"]) {
    block-size: 0;
}
@media (prefers-reduced-motion: reduce) {
    .palette-card :deep([data-color-strip][data-orientation="horizontal"]) {
        transition: none;
    }
}

/* X·§0hm D-24 (supersedes X.W12U.s2 · UIA-V-30's second meta row): below
 * 30rem of card the card is ONE row, as it is wider. The meta's two cells keep
 * the name row: the tags as their compact `N tags` reveal (PaletteCardMeta's
 * band 0, no chip beside the name, so the name is never squeezed to a few
 * characters by chips) and the vote pill. The second row cost 35 px on every
 * card (128 against 93 at 390), with the vote alone in it. The aside layout
 * keeps its own template. */
@container palette-card (width < 30rem) {
    /* X·§0hm D-24 — the name row's actions compact: the pair touch (their
     * 44 px boxes already part the two glyphs) and the row's end inset is one
     * spacing step, so the slack goes to the name. */
    .palette-card:not([data-layout="aside"]) .palette-card__menu {
        margin-inline: 0;
        gap: 0;
    }
    /* X·§0hr.2 (3) D-24 — THE ROW IS REDISTRIBUTED TO THE NAME. The name's
     * type is untouched; the row's dead space moves to it. (a) The menu pair
     * ends flush with the card's inner edge: its 44 px boxes already inset
     * the ⋯ glyph 14 px from the hairline, so the 4 px end margin was a
     * second inset. (b) The vote pill sheds its painted inline padding: on a
     * coarse pointer the 44 px target is the pill's `::after`
     * (PaletteCardMeta D-31), which grows toward the name over that space, so
     * the touch target is unchanged. X·§0ht (a) D-24.r1: the pill KEEPS its
     * start margin, the head's own gap (0.5rem); without it the colour count
     * touched the heart ("5♡0"). */
    .palette-card:not([data-layout="aside"]) :deep(.palette-meta__vote) {
        padding-inline: 0;
    }
    /* X·§0ht (a) D-24.r1 — ON A PHONE THE NAME OUTRANKS THE ROW'S EXTRAS.
     * (1) The card is its own disclosure: a tap anywhere on it toggles its
     * colours, so on a coarse pointer the chevron restated the card's verb
     * in a 44 px box, 13% of a 332 px card and the measure "Daraksha
     * Gradient" lacked at 375 and 360. It yields; the menu ⋯ keeps its own
     * target. (2) The Featured badge is its gold glyph alone: no label, no
     * ring, no pad, no 1lh-round floor. The ringed glyph was a 29 px chip that
     * took "Neon Cyberpunk"'s last 13 px at 390, and once the chevron yielded
     * a 430 card's head cleared the label's 16rem and its 100 px chip took
     * the last 8. The glyph keeps the tier and its "Featured" title. A fine
     * pointer keeps both (its boxes are 28 px).
     * X·§0ht.a11y: both yield to the EYE only (`sr-only`, the clip pattern),
     * never to the accessibility tree. The chevron is the card's one
     * `aria-expanded`, so a reader still hears the card open and close with
     * the tap; the label keeps the badge's "Featured" name (the glyph is
     * aria-hidden and a span's title names nothing). Out of flow, so the
     * row's measure is unchanged. */
    @media (pointer: coarse) {
        .palette-card:not([data-layout="aside"]) .palette-card__disclose {
            @apply sr-only;
        }
        .palette-card:not([data-layout="aside"]) :deep(.featured-badge) {
            min-inline-size: 0;
            padding: 0;
            box-shadow: none;
            background: none;
        }
        .palette-card:not([data-layout="aside"]) :deep(.featured-badge .palette-specimen__yield-3) {
            @apply sr-only;
        }
    }
}

/* The hover register (G11 · PC-4; X-DS pass 1 · V1-02): the card rises one
 * step (`translate` 0 -2px) and its hairline firms. No cast at rest and none
 * on hover — the pane plate carries the one stamp. Hover-capable pointers
 * only; reduced motion keeps the state, drops the travel. */
@media (hover: hover) {
    .palette-card:hover {
        translate: 0 -2px;
        border-color: color-mix(in oklab, var(--foreground) 32%, transparent);
    }
}
/* Under reduced motion the hairline still firms on its fade (glass 11.1.1's
 * guard no longer cuts this rule) and the card does not rise. */
@media (prefers-reduced-motion: reduce) {
    .palette-card {
        transition: border-color var(--duration-fast) var(--ease-standard);
    }
    .palette-card:hover {
        translate: none;
    }
}

/* vj-morph geometry for the rename unfurl: drops in from above (enter and
 * exit share the -0.5rem offset) with the family height morph. */
.rename-morph {
    --vj-morph-y: -0.5rem;
    --vj-morph-exit-y: -0.5rem;
    --vj-morph-collapse: 0px;
    --vj-morph-expanded: 3rem;
}
</style>
