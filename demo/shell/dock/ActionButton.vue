<template>
    <Popover
        v-if="!hidden"
        trigger="hover"
        :open="open"
        @update:open="onHoverOpenChange"
        :close-delay="0"
        :open-delay="300"
        class="pointer-events-auto"
    >
        <PopoverTrigger as-child>
            <!-- X.W12U.m · A2-VA-L2-6 (value half, A2-VA-X-9): the seat IS the
                 dock's own control. It was a consumer `<button>` held to 32×32
                 by a scoped rule no glass touch floor reaches; as a DockControl
                 its hit cell is `--dock-control-size`, which the producer's
                 density clamp lifts to `--dock-touch-target` (44px) on a coarse
                 pointer. DockControl keeps a disabled seat focusable
                 (`aria-disabled`) and suppresses its activation. -->
            <DockControl
                class="action-button-wrapper"
                :aria-label="title"
                :disabled="disabled || false"
                @click="handleClick"
            >
                <!-- A seat whose glyph changes (Copy's check, a beat after the
                     copy lands) morphs between the two, never cuts. The press
                     flash rides the glyph that was pressed. The FORTIETH K-2:
                     the glyph is keyed by its ICON, so a seat whose name
                     changes across a page change (its state, its view's
                     wording) keeps the glyph it shows still. -->
                <Transition name="vj-morph" mode="out-in">
                    <component
                        :is="icon"
                        :key="iconKey"
                        aria-hidden="true"
                        :class="[
                            'action-icon w-6 h-6 stroke-foreground transition-[transform,stroke]',
                            iconClass,
                            disabled && 'opacity-50',
                            clickedIcon === icon && (rotateOnClick ? 'action-rotate' : 'action-flash'),
                        ]"
                        :style="{ ...activeStyle, '--flash-color': cssColorOpaque ?? 'currentColor', '--hover-color': cssColorOpaque ?? 'currentColor' }"
                    />
                </Transition>
                <span v-if="label" class="action-label">{{ label }}</span>
            </DockControl>
        </PopoverTrigger>
        <PopoverContent class="pointer-events-auto font-display">
            <div>
                <!-- T.W4-6 (T-15/F7): the popover TITLE speaks the display
                     voice on its own class list — the bare `text-subheading`
                     set the body family directly on this node, silently
                     overriding the parent's `font-display` intent. -->
                <p class="font-display font-medium text-subheading">{{ title }}</p>
                <p class="text-small text-muted-foreground">{{ description }}</p>
            </div>
        </PopoverContent>
    </Popover>
</template>

<script setup lang="ts">
import { computed, shallowRef, type Component } from "vue";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@mkbabb/glass-ui/popover";
import { DockControl, useOptionalDockContext } from "@mkbabb/glass-ui/dock";

const dock = useOptionalDockContext();

// A2-VA-L1-16: the seat's hint is one key of its bar's popup mutex
// (shared/usePopupMutex, held by GenericActionBar) — the seat reads only its own
// `open`, never the whole bar's state.
const { open = false, icon } = defineProps<{
    icon: Component;
    open?: boolean;
    title: string;
    description: string;
    label?: string | undefined;
    iconClass?: string | undefined;
    activeStyle?: Record<string, string> | undefined;
    disabled?: boolean | undefined;
    hidden?: boolean | undefined;
    cssColorOpaque?: string | undefined;
    rotateOnClick?: boolean | undefined;
}>();

const emit = defineEmits<{
    action: [];
    "update:open": [value: boolean];
}>();

// One key per icon component this seat has shown (a component is not a
// key type), so the same icon always renders the same glyph node.
const iconKeys = new WeakMap<Component, number>();
let iconCount = 0;
const iconKey = computed(() => {
    let key = iconKeys.get(icon);
    if (key === undefined) {
        key = ++iconCount;
        iconKeys.set(icon, key);
    }
    return key;
});

function onHoverOpenChange(v: boolean) {
    emit("update:open", v);
    if (v) {
        dock?.keepOpen();
    } else {
        dock?.release();
    }
}

const clickedIcon = shallowRef<Component | null>(null);

function handleClick() {
    emit("update:open", false);
    clickedIcon.value = icon;
    setTimeout(() => {
        clickedIcon.value = null;
    }, 400);
    emit("action");
}
</script>

<style scoped>
@reference "../../styles/foundation.css";

.action-icon:hover {
    transform: scale(1.2);
    stroke: var(--hover-color);
}
/* X.W12.e: the action-pulse / action-spin keyframes live in
 * styles/animations.css (moved, never deleted — 0 local dock keyframes). */
.action-flash {
    animation: action-pulse 0.4s var(--ease-standard) forwards;
}
.action-rotate {
    animation: action-pulse 0.4s var(--ease-standard) forwards,
               action-spin 0.4s var(--ease-standard) forwards;
}
/* Under reduced motion a press answers by its stroke alone: the flash colour
   fades back on the same clock, with no swell or turn, and the hover holds
   the glyph's size. glass 11.1.1 no longer stills these unlayered rules. */
@media (prefers-reduced-motion: reduce) {
    .action-icon:hover {
        transform: none;
    }
    .action-flash,
    .action-rotate {
        animation: action-tone 0.4s var(--ease-standard) forwards;
    }
}
</style>
