<template>
  <div 
    class="tw-inline-block"
    :class="{ 'tw-p-2': type === 'link' }"
    >
    <button
      v-if="type !== 'link'"
      v-bind="$attrs"
      :type="type"
      :disabled="disabled"
      :class="variantClasses[variant]"
      @click="onClick"
    >
      <slot />
    </button>

    <a
      v-else
      v-bind="$attrs"
      :href="href"
      :target="external ? '_blank' : '_self'"
      class="tw-cursor-pointer"
      :class="{ 'tw-pointer-events-none tw-opacity-75': disabled }"
      @click="onClick"
    >
      <slot />
    </a>
  </div>
</template>

<script setup lang="ts">
import type { PropType } from "vue";

type ButtonVariant = "default" | "primary" | "danger";

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();

defineOptions({ inheritAttrs: false });

const props = defineProps({
  disabled: {
    type: Boolean,
    default: false,
  },
  type: {
    type: String as PropType<"button" | "submit" | "link">,
    default: "button",
  },
  variant: {
    type: String as PropType<ButtonVariant>,
    default: "default",
  },
  href: {
    type: String,
    default: undefined,
  },
  external: {
    type: Boolean,
    default: false,
  },
});

const variantClasses: Record<ButtonVariant, string> = {
  default: "",
  primary: "tw-border-sky-600 tw-bg-sky-600 tw-text-white hover:tw-border-sky-700 hover:tw-bg-sky-700 hover:tw-text-white disabled:tw-opacity-50 disabled:tw-cursor-not-allowed",
  danger: "tw-border-red-600 tw-bg-red-600 tw-text-white hover:tw-border-red-700 hover:tw-bg-red-700 hover:tw-text-white disabled:tw-opacity-50 disabled:tw-cursor-not-allowed",
};

const onClick = (event: MouseEvent) => {
  if (!props.disabled) {
    emit("click", event);
  }
};
</script>
