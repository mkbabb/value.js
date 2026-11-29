<script setup lang="ts">
import { useTemplateRef, toRef } from "vue";
import { useMixingAnimation } from "./composables/useMixingAnimation";
import type { AnimationPhase, MixResult } from "../composables/useMixingState";

const { phase, result } = defineProps<{
    phase: AnimationPhase;
    result: MixResult | null;
}>();

// The ONE clock's completion event — the phase machine's only forward edge.
const emit = defineEmits<{ settled: [] }>();

const hostRef = useTemplateRef<HTMLDivElement>("paintHost");

const { warm, anticipate } = useMixingAnimation(hostRef, toRef(() => phase), {
    result: toRef(() => result),
    onSettled: () => emit("settled"),
});

defineExpose({
    /** The visitor is reaching for Mix: build the paint's program now if the
     *  pane's idle moment has not come yet (intent before the press). */
    warm: () => warm(true),
    /** The press: each chip's paint begins to swell on this frame; true when
     *  it has (the mix then lands on the task after the frame is shown). */
    anticipate,
});
</script>

<template>
    <!-- The paint's stage: a narration creates its canvas here and removes it
         when it ends. Decorative; hidden from assistive tech. -->
    <div
        ref="paintHost"
        class="mix-paint-host absolute inset-0 pointer-events-none z-controls overflow-hidden"
        aria-hidden="true"
    />
</template>
