<template>
    <div>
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
                        @click="emit('add')"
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
</template>

<script setup lang="ts">
// The one part of the swatch row that shows the live colour. It injects the
// colour, so a colour step renders this slot and not the TransitionGroup it
// stands in (CurrentPaletteEditor). One root element, with no comment beside
// it: the group moves elements only.
import { inject } from "vue";
import { Plus } from "@lucide/vue";
import { Button } from "@mkbabb/glass-ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@mkbabb/glass-ui/tooltip";
import { CSS_COLOR_KEY } from "../../../color-session/keys";
import { formatCssCaption } from "../../../color-session/format-color";
import { WatercolorDot } from "../../../shared/ui/watercolor-dot";

const emit = defineEmits<{ add: [] }>();
const cssColorOpaque = inject(CSS_COLOR_KEY)!;
</script>

<style scoped>
/* The add-slot host Button fills with the ghost dot (the dot's own inline style
 * pins position:relative, so it sizes by w/h, never by inset); the Plus glyph is
 * the absolutely placed child, centred at its flex static position. */
.add-slot-ghost {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
</style>
