<!-- SERVED MODEL: claude-opus-5-5 -->
<script setup lang="ts">
/**
 * GradientStopInspector — the selected stop's row (A2-VA-L1-11: split out of
 * the 1099-line GradientStopEditor, which carried the rail AND this row).
 *
 * The row is the stop's colour, its position and its removal (X-W6 · X.W6.b —
 * b3/b4; FIFTY-THIRD I: a stop's colour could be changed only by typing CSS,
 * though the model has always had `setStopColor`). It renders what the rail's
 * selection and removal owner hand it (GradientStopRail's scoped slot —
 * GradientVisualizer composes the two) and asks; it owns no selection and no
 * removal rule of its own. It sits inside the rail's seat, so it reads the
 * seat's geometry tokens (`--rail-gutter`, `--rail-hit`).
 *
 * The colour field takes any CSS colour. Enter or leaving the field applies
 * it; an unreadable colour is refused (the field's ring and a line under it
 * say so, and the stop keeps its colour). It never rewrites what is being
 * typed.
 */
import { computed, ref, watch } from "vue";
import { X } from "@lucide/vue";
import { parseCssColor } from "@mkbabb/value.js/css";
import { Input } from "@mkbabb/glass-ui/input";
import { NumberField, NumberFieldInput } from "@mkbabb/glass-ui/number-field";
import { Button } from "@mkbabb/glass-ui/button";
import type { GradientStop } from "../model/types";
import { useReducedFade } from "../../../shell/reducedFade";

const { stop, index, count, refusal, notice } = defineProps<{
    /** The selected stop, or null when nothing is selected. */
    stop: GradientStop | null;
    /** Its ordinal (0-based) on the rail. */
    index: number;
    /** How many stops the rail holds. */
    count: number;
    /** Why removal is refused right now, or null when it is legal. */
    refusal: string | null;
    /** The seat's polite channel: a refusal or a completed removal. */
    notice: string;
}>();

const emit = defineEmits<{
    /** A committed position entry (0–100), already parsed and clamped. */
    position: [value: number | null | undefined];
    /** A colour the parser read: the literal as typed. */
    color: [css: string];
    remove: [];
}>();

/** One decimal place: the precision the field shows and commits. */
function round1(position: number): number {
    return Math.round(position * 10) / 10;
}

// The field's draft: the stop's colour until the hand changes it. A new
// selection (or a colour applied elsewhere) re-seeds it.
const draft = ref(stop?.cssColor ?? "");
const refused = ref(false);
watch(
    () => [stop?.id, stop?.cssColor] as const,
    () => {
        draft.value = stop?.cssColor ?? "";
        refused.value = false;
    },
);

function applyColor() {
    if (!stop) return;
    const css = draft.value.trim();
    if (css === stop.cssColor) {
        refused.value = false;
        return;
    }
    if (css === "" || !parseCssColor(css).ok) {
        refused.value = true;
        return;
    }
    refused.value = false;
    emit("color", css);
}

const colorStatus = computed(() => (refused.value ? `"${draft.value}" is not a colour.` : ""));

// Reduced motion is a fade, never a cut: the Remove seat and the refusal line.
const { fadeHooks, fadePresence } = useReducedFade();
const refusalRow = ref<HTMLElement | null>(null);
watch(refused, (now) => fadePresence(refusalRow.value, now));
</script>

<template>
    <!-- X.W12U.h · A2-VA-L3-7: with no selection the row is empty (no hint
         line, restraint 2026-11-09). Its arrival and leaving are the rail's
         presence tween (GradientVisualizer). -->
    <div
        class="stop-inspector flex flex-wrap items-center gap-x-3 gap-y-2"
        data-testid="gradient-stop-inspector"
    >
        <template v-if="stop">
            <!-- The colour, as its literal (the selected stop above shows it). -->
            <label class="stop-color flex flex-col min-w-0">
                <span class="sr-only">Stop {{ index + 1 }} of {{ count }} colour</span>
                <Input
                    v-model="draft"
                    size="sm"
                    class="stop-color__field"
                    data-testid="gradient-stop-color"
                    aria-label="Selected stop colour"
                    autocomplete="off"
                    spellcheck="false"
                    enterkeyhint="done"
                    :invalid="refused"
                    @change="applyColor"
                    @keydown.enter.prevent="applyColor"
                />
                <!-- A refused colour is said where the eye is, not by the ring
                     alone (judge, should-fix 6: on a dark accent ground glass's
                     invalid ring reads as focus). It grows in under the field;
                     the polite channel below says it to a screen reader. -->
                <span
                    ref="refusalRow"
                    class="row-presence"
                    :data-present="refused ? '' : undefined"
                    aria-hidden="true"
                >
                    <span><span class="stop-color__refusal">Not a colour</span></span>
                </span>
            </label>

            <label class="stop-inspector-field flex items-center gap-1.5">
                <NumberField
                    class="stop-position-field"
                    :model-value="round1(stop.position)"
                    :min="0"
                    :max="100"
                    :step="0.1"
                    :format-options="{ maximumFractionDigits: 1 }"
                    @update:model-value="(v) => emit('position', v)"
                >
                    <NumberFieldInput
                        data-testid="gradient-stop-position"
                        inputmode="decimal"
                        aria-label="Selected stop position, percent"
                    />
                </NumberField>
                <span class="plate-ink" aria-hidden="true">%</span>
            </label>

            <!-- X-DS pass 1 (V1-16): glass's quiet Button. R-04: it stands
                 only where it can act. At the two-stop floor it is absent; a
                 keyboard Delete there is still answered on the polite channel
                 below. Its arrival and leaving are the morph family's. -->
            <Transition name="vj-morph" v-bind="fadeHooks">
                <Button
                    v-if="refusal === null"
                    emphasis="quiet"
                    size="xs"
                    aria-label="Remove selected stop"
                    class="stop-inspector-remove"
                    @click="emit('remove')"
                >
                    <X class="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove</span>
                </Button>
            </Transition>
        </template>

        <!-- One polite channel for what a keyboard trigger would otherwise
             do in silence (a refused Delete, a completed removal, a refused
             colour). -->
        <p class="sr-only" role="status">{{ colorStatus || notice }}</p>
    </div>
</template>

<style scoped>
.stop-inspector {
    padding-top: var(--rail-gutter);
}
/* The field holds a long literal ("oklch(75% 0.15 145deg)") whole without
   stretching across a desk pane: it takes the row's room up to 24rem, and
   where the row cannot give it 17rem (a phone) it takes the row to itself and
   the position wraps under it, so the literal is never cut. */
.stop-color {
    flex: 1 1 17rem;
    min-inline-size: 0;
    max-inline-size: 24rem;
}
.stop-color__field {
    inline-size: 100%;
    font-family: var(--font-mono, ui-monospace, monospace);
}
/* X.W12.u2 (UIA-V-45): glass's NumberField owns the field's plate, padding,
   radius and focus ring; the seat only sizes its CONTENT box for "100.0" in the
   input's own tabular numerals (content-box, so glass's padding sits outside). */
.stop-position-field :deep(input) {
    box-sizing: content-box;
    inline-size: 5ch;
    font-variant-numeric: tabular-nums;
    text-align: end;
}
/* The plate, radius and focus ring are glass Button's own (X-DS pass 1 ·
   V1-16). The seat keeps only the target floor and the destructive hover
   INK. At the floor the control is absent (R-04), not refused. */
.stop-inspector-remove {
    min-block-size: var(--rail-hit);
}
.stop-inspector-remove:hover:not(:disabled) {
    color: var(--destructive);
}
/* The refusal: a line under the field, in the destructive ink at the reading
   size. */
.stop-color__refusal {
    display: block;
    padding-block-start: 0.25rem;
    font-size: var(--type-small);
    color: var(--destructive);
}
</style>
