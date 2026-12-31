<template>
    <div
        class="dashed-well current-palette-well"
        :data-empty="savedColorStrings.length === 0 || undefined"
    >
        <!-- X.W12U.h · A2-VA-L3-4: with no swatches the well is ONE line, the
             caption and the add slot side by side; it spent a caption row and a
             second row holding the lone "+" before the first saved palette. -->
        <!-- X-DS pass 9 (P9R-05): empty, the row is the one command — a click
             on "Start a new palette" adds the current colour, as the trailing
             add slot does. The slot stays the keyboard stop and the accessible
             name; the row only widens its pointer target, so the label's
             action rung is a promise the hit area keeps. -->
        <div
            class="flex items-baseline gap-2"
            :class="savedColorStrings.length === 0 && 'cursor-pointer'"
            data-well-label-row
            @click="savedColorStrings.length === 0 && addCurrentColor()"
        >
            <!-- X-DS V8C-02: the well's label is the pane's action, so it speaks
                 the body rung in foreground ink at 600 — one step over
                 EmptyState's statement (body, 500) on every host, rather than
                 ranking under it as a muted small caption. -->
            <span
                class="text-body font-display font-semibold text-foreground"
            >
                {{
                    savedColorStrings.length > 0
                        ? "Current palette"
                        : "Start a new palette"
                }}
            </span>
            <!-- X-DS value pass 6 (V6C-02): the app's ONE count idiom
                 (PaletteSpecimen): a bare muted mono tabular numeral on the
                 label's baseline, beside it; the noun lives in `title`
                 (S.W5-7's singular form — "1 color", never "1 colors"). -->
            <span
                v-if="savedColorStrings.length > 0"
                class="text-mono-small tabular-nums text-muted-foreground shrink-0"
                :title="`${savedColorStrings.length} color${savedColorStrings.length === 1 ? '' : 's'}`"
            >{{ formatCount(savedColorStrings.length).text }}</span>
        </div>
        <!-- color-40 L-7: a list of swatches sits on the band. Empty, the row
             holds the add slot alone beside the caption, so it takes no ground
             (a band there is a square box at the well's end). -->
        <TransitionGroup
            name="vj-enter"
            tag="div"
            class="swatch-row flex items-center gap-2.5 flex-wrap"
            :class="savedColorStrings.length > 0 && 'swatch-band swatch-band--bleed'"
        >
            <SwatchHoverMenu
                v-for="({ color, key }, i) in swatches"
                :key="key"
                :color="color"
                :open="currentSwatchPopoverIndex === i"
                size="lg"
                :ghost="isSwatchEditing(i)"
                @update:open="(v: boolean) => onCurrentSwatchOpenChange(v, i)"
            >
                <template #actions>
                    <!-- W5-a11y: icon-only swatch action buttons need accessible names -->
                    <button :aria-label="`Edit color ${formatCssCaption(color)}`" @click="onCurrentSwatchEdit(color, i)" class="p-1.5 rounded-sm hover:bg-accent active:scale-95 active:bg-accent/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                        <Pencil class="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button :aria-label="`Copy color ${formatCssCaption(color)}`" @click="onCurrentSwatchCopy(color)" class="p-1.5 rounded-sm hover:bg-accent active:scale-95 active:bg-accent/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                        <Copy class="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button :aria-label="`Remove color ${formatCssCaption(color)} from palette`" @click="onCurrentSwatchRemove(color, i)" class="p-1.5 rounded-sm hover:bg-accent active:scale-95 active:bg-accent/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                        <Trash2 class="w-4 h-4 text-destructive" aria-hidden="true" />
                    </button>
                </template>
                <template #overlay>
                    <Transition name="vj-enter">
                        <div v-if="isSwatchEditing(i)" class="edit-overlay glass-floating hidden lg:flex">
                            <div class="flex items-center gap-2">
                                <!-- The FROM slot reads as the shipped ghost variant — the
                                     seeded dashed silhouette (A3, U22) — not an outline fork. -->
                                <WatercolorDot :color="color" variant="ghost" class="w-11 h-11 sm:w-12 sm:h-12 shrink-0" :seed="'edit-from-' + i" />
                                <span class="text-muted-foreground text-caption">&rarr;</span>
                                <WatercolorDot :color="cssColorOpaque" class="w-11 h-11 sm:w-12 sm:h-12 shrink-0" :seed="'edit-to-' + i" />
                            </div>
                            <div class="flex gap-2 mt-2 self-center">
                                <!-- W5-a11y: title is tooltip-only; add aria-label so AT reads it -->
                                <!-- T.W5-R5 (T-14 / D7): the per-site spatial strays
                                     (transition-all + hover:scale-110/active:scale-95 — F3)
                                     stay retired. X.W8.d (W5-BTN-INTERACTIVE-DEAD): the
                                     `btn-interactive` atom they moved onto left glass at
                                     490cc46e, so the class matched no rule and is deleted;
                                     the press/hover motion question rides O-52 R-2. -->
                                <button class="p-2 rounded-full bg-foreground/5 hover:bg-accent/50 cursor-pointer" title="Save edit" aria-label="Save edit" @click.stop="emit('commitEdit')">
                                    <Check class="w-5 h-5" :style="{ color: safeAccent }" aria-hidden="true" />
                                </button>
                                <button class="p-2 rounded-full bg-foreground/5 hover:bg-accent/50 cursor-pointer" title="Cancel edit" aria-label="Cancel edit" @click.stop="emit('cancelEdit')">
                                    <Undo2 class="w-5 h-5 text-muted-foreground" aria-hidden="true" />
                                </button>
                            </div>
                        </div>
                    </Transition>
                </template>
            </SwatchHoverMenu>
            <!-- Add current color button — wrapped in div for TransitionGroup compatibility -->
            <div key="__add__">
                <TooltipProvider :delay-duration="200">
                    <Tooltip>
                        <TooltipTrigger as-child>
                            <!-- W5-a11y: tooltip provides name but aria-label ensures AT reads it -->
                            <!-- R.W4 Lane A / A3 (U18): the add-slot is the shipped
                                 WatercolorDot ghost — the seeded dashed silhouette the
                                 committed swatch will fill — seeded by the LIVE color.
                                 X.W12.u1 (G-2 sweep · UIA-V-24): glass 7.0.0's
                                 WatercolorDot is a visual primitive (inheritAttrs:false,
                                 no `tag`, no slot) — it forwards only class/style, so the
                                 command lives on glass's Button (text emphasis, icon-only;
                                 UIA-V-24 fix shape) and the dot paints inside it. -->
                            <Button
                                emphasis="text"
                                icon-only
                                size="lg"
                                class="add-slot-ghost shrink-0 cursor-pointer"
                                data-accent-reader
                                :aria-label="`Add current color ${formatCssCaption(cssColorOpaque)} to palette`"
                                @click="addCurrentColor"
                            >
                                <WatercolorDot
                                    :color="cssColorOpaque"
                                    variant="ghost"
                                    seed="add-current-slot"
                                    class="w-full h-full"
                                />
                                <Plus class="absolute w-5 h-5 text-primary/60 pointer-events-none" aria-hidden="true" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent class="text-mono-small">
                            Add current color
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            </div>
        </TransitionGroup>
        <!-- X.W7.c (fold N-11): the swatch copy verb's verdict — the same
             feedback chip the palette card uses, bound to the CopyResult. -->
        <ActionFeedback
            :message="copyFeedback.message"
            :variant="copyFeedback.variant"
            :visible="copyFeedback.visible"
            @update:visible="copyFeedback.visible = $event"
        />
        <!-- K-INV5 degraded affordance: the save surface names its state
             when the backend is down — the palette still saves locally. -->
        <ApiStatusChip v-if="savedColorStrings.length > 0" seat="surface" class="self-start" />
        <div
            v-if="savedColorStrings.length > 0"
            class="flex items-center gap-2"
        >
            <!-- S.W5-3 (S-17): the producer Input speaks unmodified — the
                 per-instance override list (pill-strip, opaque bg, halved
                 border, SUPPRESSED focus ring — an a11y regression) is dead.
                 Only layout survives. -->
            <Input
                v-model="currentPaletteName"
                :placeholder="
                    'Palette ' + (savedPaletteCount + 1)
                "
                size="sm"
                class="flex-1"
                aria-label="New palette name"
                @keydown.enter="saveCurrentPalette"
            />
            <!-- X.W12U.s2 · UIA-V-99 · V-276: a named glass square — no per-instance
                 size, radius or border overrides. -->
            <Button
                icon-only
                size="sm"
                aria-label="Save palette"
                class="shrink-0"
                :disabled="savedColorStrings.length === 0"
                @click="saveCurrentPalette"
            >
                <Check class="w-4 h-4" aria-hidden="true" />
            </Button>
        </div>
        <div
            v-if="duplicateTarget"
            class="flex items-center gap-2 flex-wrap"
        >
            <span class="text-mono-small text-muted-foreground italic">
                "{{ duplicateTarget.name }}" already exists.
            </span>
            <Button size="sm" @click="confirmUpdatePalette">Update</Button>
            <Button size="sm" emphasis="text" @click="duplicateTarget = null">Cancel</Button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { inject, onBeforeUnmount, ref, toRef, TransitionGroup } from "vue";
import { SAFE_ACCENT_KEY } from "../../../color-session/keys";
import { formatCount, formatCssCaption } from "../../../color-session/format-color";
import "../../../shared/ui/swatch-band.css";
import { Input } from "@mkbabb/glass-ui/input";
import { Button } from "@mkbabb/glass-ui/button";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@mkbabb/glass-ui/tooltip";
import {
    Plus,
    Pencil,
    Copy,
    Trash2,
    Check,
    Undo2,
} from "@lucide/vue";
import type { Palette, PaletteColor } from "../../types";
import { WatercolorDot } from "../../../shared/ui/watercolor-dot";
import SwatchHoverMenu from "../../../shared/ui/SwatchHoverMenu.vue";
import ActionFeedback from "../../../shared/ui/ActionFeedback.vue";
import ApiStatusChip from "../../../shared/ui/api-status/ApiStatusChip.vue";
import { afterPaint } from "../../../shell/afterPaint";
import { useSwatchActions } from "./composables/useSwatchActions";

const { savedColorStrings, cssColorOpaque, savedPaletteCount, savedPalettes } =
    defineProps<{
        savedColorStrings: string[];
        cssColorOpaque: string;
        savedPaletteCount: number;
        savedPalettes: Palette[];
    }>();

const emit = defineEmits<{
    apply: [colors: string[]];
    addColor: [css: string];
    startEdit: [target: { paletteId: string; colorIndex: number; originalCss: string }];
    saved: [name: string, colors: PaletteColor[]];
    updated: [id: string, colors: PaletteColor[]];
    commitEdit: [];
    cancelEdit: [];
    clearCurrent: [];
}>();

const safeAccent = inject(SAFE_ACCENT_KEY)!;

// --- Swatch interaction state & actions ---
const {
    currentSwatchPopoverIndex,
    swatches,
    copyFeedback,
    onCurrentSwatchOpenChange,
    isSwatchEditing,
    addCurrentColor,
    onCurrentSwatchEdit,
    onCurrentSwatchCopy,
    onCurrentSwatchRemove,
} = useSwatchActions({
    savedColorStrings: toRef(() => savedColorStrings),
    cssColorOpaque: toRef(() => cssColorOpaque),
    emit,
});

// --- Current palette save ---
const currentPaletteName = ref("");
const duplicateTarget = ref<Palette | null>(null);

function colorsFromStrings(colors: string[]): PaletteColor[] {
    return colors.map((css, i) => ({ css, position: i }));
}

function saveCurrentPalette() {
    if (savedColorStrings.length === 0) return;
    const name =
        currentPaletteName.value.trim() || `Palette ${savedPaletteCount + 1}`;

    // Check for duplicate name
    const existing = savedPalettes.find(
        (p) => p.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
        duplicateTarget.value = existing;
        return;
    }

    commit((colors) => emit("saved", name, colors));
}

/**
 * The press shows first; the card and the emptied editor follow in the next
 * task (one press held its own frame for 600 ms on a phone). The colours are
 * taken at the press, and a second press before the first has landed is the
 * same press. An editor that goes away in between saves on its way out.
 */
let pending: (() => void) | null = null;
function commit(write: (colors: PaletteColor[]) => void) {
    if (pending) return;
    const colors = colorsFromStrings(savedColorStrings);
    const land = () => {
        if (pending !== land) return;
        pending = null;
        write(colors);
        currentPaletteName.value = "";
        duplicateTarget.value = null;
        emit("clearCurrent");
    };
    pending = land;
    afterPaint(land);
}
onBeforeUnmount(() => pending?.());

function confirmUpdatePalette() {
    // K-PALID: `duplicateTarget` is an existing LOCAL (store) palette — its
    // store key drives the update. Guard the honest optional `id`.
    const id = duplicateTarget.value?.id;
    if (id == null) return;
    commit((colors) => emit("updated", id, colors));
}
</script>

<style scoped>
/* R.W4 Lane A / A3 (U18/U22): the former `.swatch-editing` dashed-outline +
 * `.swatch-cutout` forks are DELETED — the being-edited slot and the edit
 * overlay's FROM slot now consume the WatercolorDot ghost variant (relocated from glass-ui into value.js at glass 8.0.0)
 * (the seeded dashed silhouette; one shape source, `shared/ui/watercolor-dot`). */

/* The add-slot host Button fills with the ghost dot (the dot's own inline style
 * pins position:relative, so it sizes by w/h, never by inset); the Plus glyph is
 * the absolutely placed child, centred at its flex static position. */
/* A2-VA-L3-4: the empty well reads as one line — caption leading, the add
 * slot trailing. Only the caption row and the swatch row (holding the slot
 * alone) are mounted then, so the column becomes a row. */
.current-palette-well[data-empty] {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
}

.add-slot-ghost {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}

/* Edit overlay — anchored so the FROM swatch aligns exactly over the original.
 * vj-enter geometry: grows from its top-left anchor; the explicit vars also
 * OVERRIDE the .swatch-row list geometry it would otherwise inherit. */
.edit-overlay {
    --vj-enter-x: 0px;
    --vj-enter-y: 0px;
    --vj-enter-scale: 0.5;
    transform-origin: top left;
    position: absolute;
    top: 0;
    left: 0;
    flex-direction: column;
    align-items: flex-start;
    z-index: var(--z-content);
    padding: 0.375rem;
    border-radius: var(--radius-lg);
    /* Offset so the padding + first swatch aligns with the original swatch position */
    margin-top: -0.375rem;
    margin-left: -0.375rem;
}
</style>
