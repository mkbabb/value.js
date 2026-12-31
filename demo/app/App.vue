<template>
    <!-- X.W5.c — the `[data-layout]` stamp is GONE with the fork it mirrored.
         It carried ONE bit ("is this viewport desktop") from the breakpoint
         composable into the stylesheet so the CSS display witnesses could
         agree with the JS mount condition. With one mount path there is no mount condition to
         agree with, and the grid answers the arrangement question from the
         space it actually has. `[data-view]` stays: the view's IDENTITY is a
         fact about the scene, not about the viewport. -->
    <div class="app-layout" :data-view="viewManager.currentView.value">
        <!-- W5-a11y: decorative aurora canvas — hidden from AT. W6-1 entrance
             (owner ruling §1.1): the canvas derive-fades in over the
             SAME-material `--saved-bg` ground once the field is drawable
             (`auroraArrived`), so the load carries no dark→light snap. W7-3: the
             `data-glass-field-canvas` stamp threads the live field to samplers —
             the full luma-truth rationale lives with useAtmosphereBoot.
             X.W12.a · UIA-V-1 / OA-18 — the field is VIEWPORT-FIXED
             (`fixed inset-x-0 top-0 h-lvh`), never document-sized. As an
             `absolute inset-0` child of the growing `.app-layout` it measured
             1440×7578 CSS px on `/` (the About pane), a 2160×11368 backing
             store at the producer's 1.5 DPR cap, past WebGPU's 8192
             `maxTextureDimension2D`: every frame raised a GPUValidationError
             and the field froze or died. The atmosphere is a backdrop, so it
             belongs to the viewport; `lvh` (not `inset-0`'s dynamic height)
             keeps the backing store stable while mobile toolbars retract.
             X.W12U.m · A2-VA-L2-2 — the backdrop paints BEHIND the document
             (`-z-1`). A positioned `z-index: auto` box paints above every
             in-flow, non-positioned box of its stacking context, so the fixed
             canvas covered the route H1 on every route (0 H1 ink pixels in a
             frame of `/generate`); at `-1` it paints over the root's ground
             and under all content, which is what a backdrop is. -->
        <canvas
            ref="atmosphereCanvas"
            class="atmosphere-canvas fixed inset-x-0 top-0 -z-1 w-full h-lvh pointer-events-none"
            :class="overture.b2.value && 'atmosphere-canvas--arrived'"
            :style="
                mounted && auroraCssGradient
                    ? { backgroundImage: auroraCssGradient }
                    : undefined
            "
            aria-hidden="true"
            data-testid="atmosphere-canvas"
            data-glass-field-canvas
        />
        <!-- W5-a11y: nav landmark. T-31 (T.W6): the nav IS the dock band —
             row 1 of the two-band grid, in-flow, zero z-index arms; the scene
             band sits below (style.css §App layout). W2-3 (T.W2 · B1 dock
             voice): the dock arrives AS the pill — veiled during the producer
             mount-morph, revealed through the plate-land family (the M-14
             booked-interim; mechanism in boot/useDockArrival.ts). X.W12U.o5c
             (§0fv.2): the band paints veiled in the first task; the dock
             itself mounts in the task after first paint (`dockMounted`). -->
        <nav
            ref="dockNav"
            class="dock-band"
            aria-label="Application navigation"
            :class="[
                !dockRevealed && 'overture-dock-veiled',
                dockRevealed && !prmInstant && 'overture-dock-land',
            ]"
            @transitionend.capture="onDockMorphSettled"
            @animationend="onDockLandEnd"
        >
            <component
                :is="dockComponent"
                v-if="dockMounted && dockComponent"
                :link-copied="linkCopied"
                :edit-target="activeEditTarget"
                @share-link="shareLink"
                @commit-edit="commitEdit"
                @cancel-edit="cancelEdit"
            />
        </nav>

        <!-- W5-a11y: main landmark for pane content. X.W5.a · EB-30 — the
             landmark takes its name FROM the route title, so it can never
             announce a scene that is no longer mounted (the former static
             `aria-label="Color tool panes"` named one through every catch and
             every route change). -->
        <main class="pane-main" :aria-labelledby="ROUTE_TITLE_ID">
            <!-- X.W5.a · gate A5 (MT-F003 / App D-4) — ONE route H1 inside
                 <main>, speaking the schema's own label. The constitution's
                 seven focus origins target this node, which is why it is
                 focusable-by-script (`tabindex="-1"`) and not focusable by tab.
                 X-DS value pass 8 (V8C-01): the name is said ONCE. Where a
                 pane title says the view's label (a `titled` region: Browse,
                 Extract, Mix, Generate, Gradient, Atmosphere, Blob, Not Found;
                 pass 9 · V9C-01: Palettes, whose "My Palettes" ends on it;
                 pass 18 · V18C-03: the five admin consoles) that title is
                 this H1 (PaneShell), and no caption prints here.
                 COHESION §0gf.2(a) (owner OD19-V4, reversing §0ge.7 VC5-01):
                 where no pane says it ("Home") the H1 stays in <main> as
                 visually-hidden text. The visible caption mounted in flow on
                 every titled→Home swap and pushed the pane row down 23–25 px;
                 hidden, it names <main> and takes focus but occupies no
                 layout. X.W11.v1 (O-10d): hidden is not voiceless; the
                 route H1 keeps the display face it spoke while visible
                 (`font-display`, dropped at bdd97b752), so the heading
                 census still reads one title voice across the walk. -->
            <h1
                v-if="!routeTitledByPane"
                :id="ROUTE_TITLE_ID"
                class="sr-only font-display"
                tabindex="-1"
            >
                {{ currentConfig.label }}
            </h1>

            <!-- X.W5.a · gate A7 — the shell's ONE polite region, written by
                 the ROUTE-SETTLEMENT commit and by nothing else.
                 LOCK (⟨AdminListSkeleton⟩, verbatim, binding): this is a
                 route-settlement node and "may never be cited as this cure"
                 for load-completion / `aria-busy` announcements — that
                 contract is the boundary's and stays NO-WAVE-OWNER. -->
            <p class="sr-only" role="status" aria-live="polite">
                {{ routeAnnouncement }}
            </p>

            <!-- ═══ X.W5.c · V·L2 — ONE MOUNT PATH (gates C1/C3/C5/C8) ═══════
                 The scene's regions, IN ORDER, every one of them, at every
                 viewport. What stood here was a `v-if` / `v-else` fork on a
                 desktop predicate, over THREE hand-written slots, and the fork
                 is the defect:
                 a region below the compound breakpoint was not hidden, it was
                 NOT MOUNTED — so `#/` rendered 69 characters at 390 against
                 1751 at 1440 (3.9%, gate C1's born-RED), and crossing the query
                 destroyed every `<KeepAlive>` cache and both WebGL contexts on
                 the way past (gate C5: canvas identity kept 1 of 2).

                 Nothing here reads a viewport. The GRID decides how many
                 columns the regions get (shell.css `.pane-container`, an
                 intrinsic `auto-fit` track list), and when only one fits they
                 stack into the one scrolling column the block law
                 (X.W5.b) gave the document. `paneContainer` feeds the S.W5-10
                 device-pixel snap (card-lighting-forensics artifact 4).

                 The wrapper keeps the `.pane-wrapper` class DELIBERATELY: it is
                 the T-45 oversampled-blur carrier's seat (shell.css) and the
                 device-pixel snap's query, and the carrier is re-seated on this
                 element in this same commit (gate C6). X.W5.d (gate D3): the
                 wrapper carries its ROLE class and nothing physical — the
                 `vj-enter` pane family is keyed on the role in
                 `animations.css`, and the physical side modifiers that rode
                 here until that re-key are retired (quoted once in the wave
                 record, `execution/A/X-W5.md` § X.W5.d).

                 A seat with no region (Atmosphere has no inspector) is an empty
                 hidden element with none of the row's classes: it takes no
                 track, and its slot keeps its cached panes (useRegionSeats). -->
            <div
                ref="paneContainer"
                class="pane-container"
                :data-stage="stageShown"
                :data-companion="companion?.key"
                :data-companion-shown="companion?.shown"
            >
                <div
                    v-for="{ role, region } in seats"
                    :key="role"
                    :class="region && `pane-wrapper w-full min-w-0 min-h-0 pane-wrapper--${role}`"
                    :hidden="!region"
                    :data-pane="region?.key"
                    :data-shown="region ? (shownPane[role] ?? region.key) : undefined"
                    :role="region ? 'region' : undefined"
                    :aria-label="region?.label"
                >
                    <!-- U.W-A11Y · U-F58 + X.W5.a (gate N5, fold W5F-53): the
                         boundary sits PER REGION and OUTSIDE `<KeepAlive>` (the
                         cached-boundary cure is KILLED by R-7). One region's
                         throw no longer withholds the others, and the caught
                         plate paints inside `.pane-container`'s positioned box
                         instead of under the atmosphere canvas — the EB-1 ink
                         loss cured by the transposition, never by the banned
                         `position:relative` patch. X.W5.d2 · EB-2's route-reset
                         arm: the boundary is keyed on the region's pane by a
                         WATCH (`reset-key`), never by `:key` — a caught plate
                         clears when the user moves to another pane, and the
                         slot's cache beneath it is never remounted. -->
                    <ErrorBoundary :reset-key="region?.key ?? ''">
                        <component
                            :is="slotFor(role, region?.component ?? null)"
                            :component="region?.component ?? null"
                            :component-key="region?.key ?? ''"
                            :component-props="region?.props"
                            :on-mount="slotReports(role).onMount"
                            transition-name="vj-enter"
                            :max="PANE_CACHE_MAX[role]"
                            appear
                            :on-appeared="slotReports(role).onAppeared"
                            :flip="flip"
                        />
                    </ErrorBoundary>
                </div>
            </div>
        </main>
    </div>

    <!-- T.W6-6 (T-9, landed through the W5 App.vue queue — the ONE round-4
         App.vue writer): the dev-misconfig BANNER mount is REMOVED (the owner:
         "This banner should be removed", re-confirmed live at R10/W4.5). The
         misconfigured-state affordance re-homes as Lane D's dock status lamp
         (first-paint, dev-gated); the W0-1 honesty contract
         (availability.ts + the loud console.error) is byte-preserved. -->

    <!-- Global modals -->
    <!-- X.W11.p2 (COHESION §0ge.1(i)) — a closed dialog is not first-paint
         state: its chunk was fetched by the boot because the async wrapper
         rendered while closed. It now mounts the first time it is asked to
         open, and stays mounted so its own close transition plays. -->
    <MigratePalettesDialog
        v-if="migrateDialogWanted"
        :open="paletteManager.migration.showMigrateDialog.value"
        :count="paletteManager.library.savedPalettes.value.length"
        :mode="paletteManager.migration.migrateMode.value"
        :target="paletteManager.migration.migrateTarget.value"
        :migrating="paletteManager.migration.migrating.value"
        :error="paletteManager.migration.migrateError.value"
        @respond="paletteManager.migration.onMigrateRespond"
        @dismiss="paletteManager.migration.onMigrateDismiss"
    />

    <!-- X.W11.api (§0eh limb (a)): glass's Toaster, mounted ONCE — the seat
         the transport seam's palette-service failure toast renders into
         (`reportServiceProblem`, useApiClient.ts). -->
    <!-- X.W11.p2 (§0ge.1(i)) — the toast seat holds nothing at first paint and
         mounts in the task after it; a toast raised earlier waits in glass's
         module-level queue and renders when the seat mounts. -->
    <Toaster v-if="afterFirstPaint" />
</template>

<script setup lang="ts">
import {
    computed,
    defineAsyncComponent,
    hydrateOnIdle,
    hydrateOnInteraction,
    nextTick,
    onMounted,
    provide,
    ref,
    shallowRef,
    useTemplateRef,
    watch,
    type Component,
    type HydrationStrategy,
} from "vue";
import { useRoute } from "vue-router";
import { useDocumentVisibility, useMounted } from "@vueuse/core";

import type { ColorModel, EditTarget } from "../color-session/color-model";
import { ColorPicker } from "../picker";
import { CSS_COLOR_KEY, EDIT_TARGET_KEY, COLOR_MODEL_KEY } from "../color-session/keys";

import PaneSlot from "../shell/PaneSlot.vue";
// U.W-A11Y · U-F58: the focus-managed / SR-announced boundary that catches a
// pane render throw instead of white-screening (never a silent dead plate).
import ErrorBoundary from "./ErrorBoundary.vue";

import { useCustomColorNames } from "../color-session/useCustomColorNames";
import { useColorUrl } from "../color-session/useColorUrl";

import {
    ROUTE_TITLE_ID,
    useViewManager,
    VIEW_MANAGER_KEY,
    type RegionRole,
} from "../shell/useViewManager";
import { useColorPipeline } from "../color-session/useColorPipeline";
import { usePaneRouter, PANE_CACHE_MAX, preloadPane, type ResolvedRegion } from "../shell/usePaneRouter";
import { useRegionSeats } from "../shell/useRegionSeats";
import { useSceneTargets } from "../shell/useSceneTargets";
import { flipRegions } from "../shell/flipRegions";
import { usePaletteWiring } from "./composables/usePaletteWiring";
import { useClipboard } from "@mkbabb/glass-ui/dom";
import { Toaster } from "@mkbabb/glass-ui/toast";
import { useAtmosphereBoot } from "./composables/boot/useAtmosphereBoot";
import { resolveHydratedBootModel } from "./composables/boot/hydrate";
import { useOverture, OVERTURE_KEY } from "./composables/boot/useOverture";
// X.W11.p2 (COHESION §0ge.1(ii)) — the dock is not imported here: its chunk left
// the first-paint graph and `dockComponent` is resolved by useDockArrival.
import { dockComponent, useDockArrival } from "./composables/boot/useDockArrival";
import { useDevicePixelSnap } from "./composables/useDevicePixelSnap";
import { answerEarlyPress, dropEarlyPress, holdsEarlyPress, stopEarlyPress } from "./composables/boot/earlyPress";

// X.W12U.g2d (COHESION §0fr.1): the migrate dialog opens only on a login that
// finds local palettes to move, never before first paint, so it is a LAZY
// import here at its root (the eager-graph audit, W12U-evidence/g2d/). It is
// still reached through the `dialog/` sub-barrel (U-F47 · G-DEMO-3b: never the
// raw `.vue` file), and the barrel's siblings now ride the same lazy chunk
// instead of the eager index.
// X.W11.p4b · N2 (COHESION §0gm.3 / §0gn.2(c)) — the shell's hydration was ONE
// task (1,020 ms on CI's lhci): App's setup and the hydration walk of every
// region's markup. Only the first-paint pane hydrates in it now. Every other
// region (the inspector, the action pane) hydrates its prerendered markup when
// the main thread is next idle (`hydrateOnIdle`, Vue 3.5 lazy hydration),
// through an async wrapper over the SAME PaneSlot, so the vnode tree the
// prerender rendered is the tree hydrated. A client first view (no shell) has
// nothing to hydrate and renders PaneSlot directly.
const HYDRATES_SHELL =
    import.meta.env.SSR || document.documentElement.dataset.firstView === "shell";
// X.W11.p4c (COHESION §0go.2(a)) — the shell's panes now paint from the first
// frame, so a region must hydrate the markup it painted, never re-mount it. A
// lazy region's PaneSlot renders its plate phase until the pane's chunk has
// resolved, and the plate phase is not the tree the prerender rendered: the
// resolved pane would then MOUNT over the painted one, with a second entrance.
// So the region's idle hydration also waits for its pane's chunk (the same
// one load `preloadPane` shares with the slot); a failed chunk hydrates the
// slot, whose plate phase shows the error plate as on any client view.
// X.W11.p4d T1 (COHESION §0gs.4) — the stage's hydration walk left the App
// mount task too. Its markup is painted from the shell, so only its
// interactivity waits, and never on idle alone: the first pointer, key or
// focus input on the region hydrates it at once (Vue replays that event on the
// hydrated tree), and an idle main thread hydrates it otherwise.
const STAGE_INPUTS: (keyof HTMLElementEventMap)[] = ["pointerdown", "keydown", "focusin"];
// A press made before any of this could hear it is the region's too (earlyPress.ts):
// it hydrates the region it landed in at once, and is answered when it is alive.
const hydrateWhenAsked =
    (inputs: (keyof HTMLElementEventMap)[]): HydrationStrategy =>
    (hydrate, forEach) => {
        const region: Element[] = [];
        forEach((el) => void region.push(el));
        let hydrated = false;
        let stopInput: (() => void) | void;
        let stopIdle: (() => void) | void;
        const once = (answer: () => void) => {
            if (hydrated) return;
            hydrated = true;
            stopIdle?.();
            stopInput?.();
            hydrate();
            void nextTick(() => {
                answer();
                drawnRegions -= 1;
                if (drawnRegions === 0) stopEarlyPress();
            });
        };
        const alive = () => once(() => answerEarlyPress(region));
        if (holdsEarlyPress(region)) {
            alive();
            return;
        }
        // Vue gives the input that hydrates a region to it itself.
        if (inputs.length > 0) {
            stopInput = hydrateOnInteraction(inputs)(() => once(() => dropEarlyPress(region)), forEach);
        }
        stopIdle = hydrateOnIdle()(alive, forEach);
        return () => {
            stopIdle?.();
            stopInput?.();
        };
    };
/** The regions drawn from the document and not alive yet. */
let drawnRegions = 0;
const idleHydratedSlots = new Map<RegionRole, Component>();
function slotFor(role: RegionRole, firstPane: Component | null): Component {
    if (!HYDRATES_SHELL) return PaneSlot;
    let slot = idleHydratedSlots.get(role);
    if (slot === undefined) {
        slot = defineAsyncComponent({
            loader: async () => {
                const loading = firstPane === null ? null : preloadPane(firstPane);
                if (loading !== null) await loading.then(noop, noop);
                return PaneSlot;
            },
            hydrate: hydrateWhenAsked(role === "stage" ? STAGE_INPUTS : []),
        });
        drawnRegions += 1;
        idleHydratedSlots.set(role, slot);
    }
    return slot;
}
const noop = () => {};

// X.W11.p4c — a lazily hydrated region hydrates only if it is not updated
// first (Vue skips the hydration of an async wrapper patched before its
// strategy fires, and re-renders it over the painted markup). Every App render
// used to hand each slot a NEW mount and settlement callback (a fresh
// `bindPane` closure, an inline arrow), so the boot's own early re-renders
// patched the inspector's wrapper and re-mounted its pane. The callbacks are
// one pair per region role, made once.
const slotReportsByRole = new Map<
    RegionRole,
    {
        onMount: (instance: unknown, key: string) => void;
        onAppeared: (el: Element | null) => void;
    }
>();
// X.W11.o1 (COHESION §0gq.2(a), OD19-V7-390-ORDER) — the pane each region
// DISPLAYS, as its slot reports it, stamped as the wrapper's `data-shown`.
// The route-time `data-pane` moves at the input, but the slot commits its pane
// after its hold and swaps it after the leave. shell.css's one-track order
// rule reads this stamp, so the regions reorder when the panes do. A null
// report is an unmount, and it carries the slot's NEXT key, so it never
// stamps. Until a region's first report (and again after the region leaves
// the scene), the stamp is the route key, which is what a freshly mounted
// slot commits at once.
const shownPane = ref<Partial<Record<RegionRole, string>>>({});

function slotReports(role: RegionRole) {
    let reports = slotReportsByRole.get(role);
    if (reports === undefined) {
        const bind = bindPane(role);
        reports = {
            onMount: (instance: unknown, key: string) => {
                if (instance !== null && shownPane.value[role] !== key)
                    shownPane.value[role] = key;
                bind(instance, key);
            },
            onAppeared: (el: Element | null) =>
                role === "stage"
                    ? overture.noteLeftPlateSettled(el)
                    : overture.noteRightPlateSettled(),
        };
        slotReportsByRole.set(role, reports);
    }
    return reports;
}

const MigratePalettesDialog = defineAsyncComponent(() =>
    import("../palettes/browser/dialog").then((m) => m.MigratePalettesDialog),
);

// X.W5.a · gate A1 — the four stylesheet imports, the global dark-mode store
// and the API-client install all moved to the composition root (`main.ts`).
// App is a component, not an entry: a component that installs the app's
// stylesheets and its app-level provides is five undeclared boot contracts
// wearing a template (App L-1). The cascade ORDER travels with them, unchanged
// and stated there: utils → foundation → focus-ring → overture.

// --- Template refs ---
const atmosphereCanvas = useTemplateRef<HTMLCanvasElement>("atmosphereCanvas");

// --- W2-1 (T.W2) — HYDRATION BEFORE DERIVATION, the ordering LAW ---
// The seed resolves FIRST (URL hash → storage → default, pure + synchronous)
// so the model — and every derivation graph below — is BORN hydrated; nothing
// ever paints a color the seed did not produce (LS-2; kills F-1-demo + F-3
// structurally — full rationale in boot/hydrate.ts). useColorUrl/
// restoreFromStorage keep the LIVE sync; they no longer carry the FIRST value.
const hydration = resolveHydratedBootModel();
const model = shallowRef<ColorModel>(hydration.model);

// --- S.W5-10 (card-lighting-forensics artifact 4): integer-snap the pane
//     centering — the flex remainder parks card corner arcs on fractional
//     device pixels (picker y=230.445… measured), which reads as stepped
//     corner AA under Chromium's backdrop-clip. Paint-only relative nudge. ---
const paneContainer = useTemplateRef<HTMLDivElement>("paneContainer");
useDevicePixelSnap(paneContainer);
// G3 (DESIGN.md §5.7) — every commit that can move a region runs through ONE
// flip: a slot's pane commit (PaneSlot's `flip`) and the scene's region set
// changing (below). Stable, so a pre-hydration render never patches a slot.
const flip = (apply: () => unknown) => flipRegions(paneContainer.value, apply);

// --- Color model — the ONE pipeline (S.W2 · W2-1) ---
// One composable owns the model + one derivation set + storage + the token sink.
// Provided via COLOR_MODEL_KEY so the picker subtree (and the dock's re-provide)
// consume it directly — no defineModel round-trip, no second shallowRef copy.
const pipeline = useColorPipeline(model);
const {
    cssColor,
    cssColorOpaque,
    // W3-1 (S.W3): the rAF-coalesced opaque colour — one derive per frame for
    // the atmosphere fan-out (aurora seed + --accent-live), glided across a
    // discrete change (useColourGlide) so the page's colour never cuts.
    cssColorAtmosphere,
    savedColorStrings,
    resetToDefaults,
    applyColorString,
    restoreFromStorage,
} = pipeline;
provide(COLOR_MODEL_KEY, pipeline);

// External-origin model writes (URL load): assigning model.value directly — NOT
// via pipeline.updateModel — leaves the pipeline's stableHue watch to refresh the
// hue from the incoming color (updateModel marks self-originated edits, which the
// watch skips). Mirrors the former useAppColorModel.updateModel semantics.
const patchModelExternal = (patch: Partial<ColorModel>) => {
    model.value = { ...model.value, ...patch };
};

// --- Edit target ---
const activeEditTarget = shallowRef<EditTarget | null>(null);
const onEditTargetChange = (et: EditTarget | null) => {
    activeEditTarget.value = et;
};
provide(EDIT_TARGET_KEY, activeEditTarget);
provide(CSS_COLOR_KEY, cssColorOpaque);

// --- View manager ---
const viewManager = useViewManager();
provide(VIEW_MANAGER_KEY, viewManager);
const currentConfig = computed(() => viewManager.currentConfig.value);

// --- Atmosphere boot (S.W5 · row-8 cap cure) ---
// All three document-root atmosphere/entrance side-effects (`--accent-live`
// accent axis, per-view accent tokens, aurora + hero-blob) and their provides
// (SAFE_ACCENT_KEY + AURORA_ATOMS_KEY + BLOB_CONFIG_KEY) live in one composable
// — see useAtmosphereBoot's header. App keeps only the canvas mount + the
// CSS_COLOR_KEY provide above; seeded by the rAF-coalesced colour (W3-1),
// `auroraArrived` keys the W6-1 canvas derive-in.
const { auroraCssGradient, auroraArrived } = useAtmosphereBoot(
    atmosphereCanvas,
    cssColorAtmosphere,
    currentConfig,
    // X.W11.p4c (COHESION §0go.2(b)): a hydrated shell paints its first frame
    // with the stylesheet's pre-certified inks; certification follows it.
    {
        certifyAfterPaint: HYDRATES_SHELL && !import.meta.env.SSR,
        colourLive: pipeline.colourLive,
    },
);
// X.W11.p3b (COHESION §0gl.12): the CSS-substrate gradient exists only on a
// device the WebGL field cannot serve — a property of the visitor, not of the
// first view — so it is written after mount, never into the hydrated markup.
const mounted = useMounted();

// --- W2-3 (T.W2) — THE OVERTURE: the named beat-gating DAG (B0–B4) ---
// One choreography, ordered by GATING (see useOverture's header). B2's field
// derive-in binds the canvas class above; the slots' `appear` grammar + the
// dock veil below report the plate-land events; ColorPicker consumes B4 via
// OVERTURE_KEY for the blob's emerge beat (W2-4).
const overture = useOverture(auroraArrived);
provide(OVERTURE_KEY, overture);

// The dock's B1 voice (the M-14 booked-interim) — veil + reveal + the B2
// noteDockLanded predicate live in boot/useDockArrival (full rationale there).
const dockNav = useTemplateRef<HTMLElement>("dockNav");
const { prmInstant, dockMounted, dockRevealed, onDockMorphSettled, onDockLandEnd } =
    useDockArrival(dockNav, overture);

// X.W5.c · gate C3 — the compound breakpoint predicate that drove the
// single-mount v-if (min-width 1024px AND min-aspect-ratio 1.1, read through
// the producer's breakpoint composable) is DELETED. Its own comment argued
// that sharing one compound query between the JS mount condition and the CSS
// dual grid meant "they can never disagree" — true, and beside the point: the
// two agreed perfectly on amputating a region. ⟨Dock DELTA-5 / G-L⟩'s second
// predicate (a bare min-width 1024px media query in Dock.vue) is the OTHER
// half of that disagreement and is X-W8's by name; C3 may not close while G-L
// is RED. The retired spellings are quoted once in the wave record, so C3's
// census reads zero in this file and means it.

// --- Scene-target registry (X-W4 · CC-043) ---
// The typed registry and the mount-report folding that feeds it are the
// shell's (`shell/useSceneTargets.ts`, A2-VA-L1-10); App only wires them.
const { colorPicker: colorPickerRef, scenePanes, onPaneMount } = useSceneTargets();

// --- Pane routing — one source of truth: mobile single-slot, the two desktop
//     slots, and the ONE scene action set all derive from one route table. ---
const { regions, bindPane, commitEdit, cancelEdit } = usePaneRouter(
    viewManager,
    model,
    {
        cssColor: () => cssColor.value,
        savedColorStrings: () => savedColorStrings.value,
        colorSceneTarget: () => colorPickerRef.value?.sceneActionTarget ?? null,
        scenePanes: () => scenePanes.value,
        onPaneMount,
        onEditTargetChange,
        resetToDefaults,
        updateModel: (v: ColorModel) => {
            model.value = v;
        },
    },
);
// The FORTIETH order, A and B-2: THE ROW CHANGES AT THE STAGE'S COMMIT. The
// stage commits its new pane after the answering frame has painted (PaneSlot),
// so a region joining or leaving the scene at the input re-laid the row one
// frame early: into Atmosphere the inspector left at once, the grid went to
// one track and the stage's old card widened 534 px in a frame before it was
// dealt away; out of it the inspector came at once and the centred card
// jumped 346 px. The row's region set now waits for the stage: until the stage
// displays the route's stage pane, a leaving region keeps its pane and a
// joining one waits, while the regions that stay take the route's at once
// (the stage its new pane, which it commits on its own clock). At the commit
// the set changes in the same flush, so the dealt card, the row's tracks and
// the region set land in one frame.
const rowRegions = shallowRef<ResolvedRegion[]>(regions.value);
const seats = useRegionSeats(rowRegions);
const roleSet = (list: readonly ResolvedRegion[]) => list.map((region) => region.role).join();
watch(
    [regions, () => shownPane.value.stage] as const,
    ([route]) => {
        const stage = route.find((region) => region.role === "stage");
        const committed = stage === undefined || (shownPane.value.stage ?? stage.key) === stage.key;
        if (committed || roleSet(route) === roleSet(rowRegions.value)) {
            rowRegions.value = route;
            return;
        }
        rowRegions.value = rowRegions.value.map(
            (held) => route.find((region) => region.role === held.role) ?? held,
        );
    },
    { flush: "sync" },
);
// The FORTIETH order, A: the row's split reads the pane the stage DISPLAYS
// (shell.css), so the track changes at the stage's commit, never at the input.
const stageShown = computed(() => {
    const stage = rowRegions.value.find((region) => region.role === "stage");
    return stage === undefined ? undefined : (shownPane.value.stage ?? stage.key);
});
// The region beside the stage, by its route key and by the pane it displays: the
// row's rules read both off the container (shell.css). They asked the row for
// them with `:has()`, which the engine checks again, and restyles the row for,
// as the row's own regions and panes change.
const companion = computed(() => {
    const region = rowRegions.value.find(({ role }) => role === "inspector");
    return region && { key: region.key, shown: shownPane.value.inspector ?? region.key };
});
// X.W11.o1 — a region that leaves the scene drops its `data-shown` stamp
// (`shownPane`, above), so a later return reads its route key again.
watch(
    () => rowRegions.value.map((region) => region.role),
    (roles) => {
        for (const role of Object.keys(shownPane.value) as RegionRole[])
            if (!roles.includes(role)) delete shownPane.value[role];
    },
);

// A region joining or leaving the scene re-lays the row: read First before
// this flush patches it, play once it has.
watch(
    () => roleSet(rowRegions.value),
    () => void flip(() => nextTick()),
    { flush: "pre" },
);

// --- The route's voice (gates A5 / A7) ---
// The H1 above speaks `VIEW_MAP[currentView].label`; `<main>` is named BY it;
// and the polite region below is written on route SETTLEMENT — the three are
// one act, so a silent substitution is unrepresentable. `/#/does-not-exist`
// resolved to the picker byte-for-byte before this: same render, same title,
// no announcement.
const routeTitledByPane = computed(() => currentConfig.value.regions.some((r) => r.titled));
const route = useRoute();
const routeAnnouncement = ref("");
function readablePath(path: string): string {
    try {
        return decodeURIComponent(path);
    } catch {
        // a malformed escape is read as typed — the announcement never throws
        return path;
    }
}
watch(
    () => [viewManager.currentView.value, route.path] as const,
    ([view, path]) => {
        const label = viewManager.viewMap[view].label;
        // X.W12U.s3 · UIA-V-657: the miss is announced once — the address as
        // a person typed it (decoded, without the query's colour state) — and
        // the H1 already names the view, so "Not Found" is not repeated and
        // the "showing the … scene" clause is gone.
        routeAnnouncement.value =
            view === "not-found" ? `${readablePath(path)} could not be opened.` : `${label} view`;
    },
    { immediate: true },
);

// X.W5.c — the mobile region's computed NAME is gone. It existed because one
// slot wore two identities depending on a pane index; a region now carries its
// own `label` off the schema (⟨PSC-12⟩: pane-without-label is unrepresentable),
// so the name is read where the region is rendered and nowhere else.

// --- Palette manager ---
const paletteManager = usePaletteWiring(
    colorPickerRef,
    viewManager,
    model,
    applyColorString,
    savedColorStrings,
);

// --- Share link ---
// Glass 7: scope-owned confirmation state replaces the hand-rolled copy+timer;
// `linkCopied` (a prop feed to the dock) derives off the reactive status.
const { status: linkCopyStatus, copy: copyLink } = useClipboard({ resetMs: 2000 });
const linkCopied = computed(() => linkCopyStatus.value === "success");

const shareLink = async () => {
    await copyLink(colorUrl.shareHref());
};

// --- URL sync + persistence precedence (S.W2 · W2-1; re-scoped T.W2 · W2-1;
//     re-scoped again at X.W5.a · A6) ---
// The FIRST value is hydration's (above — the model was born with it), and it
// is the ONLY reader of the address at boot: `useColorUrl`'s own setup-time
// apply is gone, so `hydration.source` is the single answer to "did the URL
// win". `useColorUrl` keeps the LIVE sync in both directions;
// `restoreFromStorage` keeps owning the savedColors restore, skipped whenever
// the URL seeded the model — the hydrated URL seed must never be overwritten
// by the stored one.
const colorUrl = useColorUrl({ model, updateModel: patchModelExternal });
if (hydration.source !== "url") restoreFromStorage();

// --- Custom color names ---
const { loadFromAPI: loadCustomColorNames } = useCustomColorNames();

// --- X.W11.p2 (COHESION §0ge.1(i)) — the boot yields at first paint ---
// The mount task paints the scene: the pane, its inks and the veiled band. What
// no first frame shows runs in the task AFTER that frame, by the same primitive
// the dock's mount uses (useDockArrival): the frame's rAF posts a message, and
// the message's task is the first one after first paint. That covers the
// custom-names registry request, the toast seat and (on first ask) the
// migration dialog.
const afterFirstPaint = ref(false);
const migrateDialogWanted = ref(false);
watch(
    () => paletteManager.migration.showMigrateDialog.value,
    (open) => {
        if (open) migrateDialogWanted.value = true;
    },
    { immediate: true },
);
onMounted(() => {
    requestAnimationFrame(() => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => {
            port1.close();
            afterFirstPaint.value = true;
            loadCustomColorNames();
        };
        port2.postMessage(null);
    });
});
// OD-3 (COHESION §0hh): names approved after boot reach an open tab — the
// registry re-reads whenever the document becomes visible again.
const documentVisibility = useDocumentVisibility();
watch(documentVisibility, (state, prev) => {
    if (state === "visible" && prev === "hidden" && afterFirstPaint.value) {
        loadCustomColorNames();
    }
});
</script>

<style scoped>
@reference "../../demo/styles/foundation.css";

/* W3-4 (S.W3 · pane-swap payload): the former height/margin/padding transition
   on .pane-wrapper is DELETED. Layout properties never animate on a pane swap
   (the grid owns the box geometry; the swap reads through the vj-enter TRANSFORM
   family). Co-transitioning height/margin/padding forced a layout + paint on
   every frame of every swap — the P1 layout-thrash (perf-transitions P1-2). The
   pane geometry rides transform/opacity only. O1105 r2 (DESIGN.md §5.7 G9):
   the ROW's split travels on `.pane-container` itself; the scene's height no
   longer does (owner 2026-11-13: dealt cards, no height tween). The wrappers
   animate no layout property. */

/* The atmosphere-canvas arrival + PRM opacity pin moved to the overture
   grammar sheet (composables/boot/overture.css — the B2 voice + gate 5b). */

/* X.W5.a — ROLE-KEYED stagger. The plate-land delay follows the region's ROLE
   (stage first, inspector behind it), so when X.W5.d re-keys the motion family
   off `--left`/`--right` the stagger does not have to move with it. This
   replaces the two inline `--overture-appear-delay` declarations that bound the
   delay to a physical side. */
.pane-wrapper--stage {
    --overture-appear-delay: var(--overture-left-delay);
}

.pane-wrapper--inspector {
    --overture-appear-delay: var(--overture-right-delay);
}

/* X.W5.c — the GHOST pane is gone. It was the desktop-right wrapper rendered
   for a view that has no companion: always in the DOM, `visibility:hidden;
   position:absolute; opacity:0`, flipped off the INCOMING config at the START
   of a dual→single swap so the departing pane was hidden and absolutized
   mid-leave and the slide distance doubled (fold W5F-06). `regions[]` has no
   empty member — a scene with one region renders one region — so the state the
   ghost existed to paint is no longer representable. */
</style>

<!-- Global grammar homes (the W2-close PP-8 cap cure — moves, not removals):
     THE OVERTURE (tokens · appear · dock voice · plate cast-in · emerge ·
     PRM collapse) → composables/boot/overture.css (imported in script setup);
     the pane-swap vj-enter geometry overrides → @styles/animations.css
     (appended beside the vj-enter base family they override). -->
