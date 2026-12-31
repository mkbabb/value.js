<template>
    <WatercolorDot :color="cssColorOpaque" :seed="seed" />
</template>

<script setup lang="ts">
// The picker's live colour as a dot. It injects the colour, so the host that
// seats it does not render on every step of a drag.
import { inject } from "vue";
import { CSS_COLOR_KEY } from "../../../color-session/keys";
import { WatercolorDot } from "../../../shared/ui/watercolor-dot";

defineProps<{ seed: string }>();
const cssColorOpaque = inject(CSS_COLOR_KEY)!;
</script>
