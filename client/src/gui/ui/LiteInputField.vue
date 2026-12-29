<template>
  <div class="tw-mb-2">
    <input
      class="tw-w-full disabled:tw-text-gray-400"
      :class="{ '!tw-border-red-500': error }"
      ref="inputElement"
      v-model="displayValue"
      :type="shouldFormat ? 'text' : type"
      :inputmode="inputMode"
      :placeholder="placeholder ?? numberPlaceholder"
      :disabled="disabled"
      :step="step"
      :maxlength="maxlength"
      :aria-invalid="!!error"
      @input="validateInput"
      @focus="onFocus"
      @blur="isFocused = false"
    >
    <p v-if="error" class="tw-mt-1 tw-text-sm tw-text-red-600">
      {{ error }}
    </p>
  </div>
</template>

<script setup lang="ts">
import type { PropType } from "vue";
import { computed, ref, watch } from "vue";

type AllowedTypes = string | number;

type AllowedInputModes =
  | "none"
  | "text"
  | "decimal"
  | "numeric"
  | "tel"
  | "search"
  | "email"
  | "url";

const emit = defineEmits<{
  "update:modelValue": [value: AllowedTypes | undefined];
}>();

const props = defineProps({
  modelValue: {
    type: [String, Number] as PropType<AllowedTypes | undefined>,
    default: undefined,
  },
  type: {
    type: String,
    default: "text",
    validator: (value: string) =>
      ["text", "password", "number", "date", "time", "email", "datetime-local"].includes(value),
  },
  inputMode: {
    type: String as PropType<AllowedInputModes>,
    default: undefined,
    validator: (value: string) =>
      ["none", "text", "decimal", "numeric", "tel", "search", "email", "url"].includes(value),
  },
  placeholder: {
    type: String,
    default: undefined,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  step: {
    type: [Number, String],
    default: undefined,
  },
  maxlength: {
    type: Number,
    default: undefined,
  },
  allowEmpty: {
    type: Boolean,
    default: false,
  },
  allowNegative: {
    type: Boolean,
    default: true,
  },
  format: {
    type: Boolean,
    default: true,
  },
  decimals: {
    type: Number,
    default: undefined,
  },
  error: {
    type: String,
    default: undefined,
  },
});

const separatorParts = new Intl.NumberFormat().formatToParts(1000.1);
const groupSeparator = separatorParts.find(x => x.type === "group")?.value ?? ",";
const decimalSeparator = separatorParts.find(x => x.type === "decimal")?.value ?? ".";
const integerFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

const internalValue = ref<AllowedTypes | undefined>(props.modelValue);
const inputElement = ref<HTMLInputElement | null>(null);
const isFocused = ref(false);
const liveText = ref("");

const inputMode = computed<AllowedInputModes | undefined>(
  () => props.inputMode ?? (props.type === "number" ? "decimal" : undefined),
);

const shouldFormat = computed(() => props.type === "number" && props.format);

const numberPlaceholder = computed(() => {
  if (props.type !== "number") return undefined;
  if (props.decimals === undefined) return "0.00";
  return props.decimals === 0 ? "0" : `0.${"0".repeat(props.decimals)}`;
});

const numberFormatter = computed(() => new Intl.NumberFormat(undefined, {
  minimumFractionDigits: props.decimals ?? 0,
  maximumFractionDigits: props.decimals ?? 20,
}));

const formatLive = (raw: string) => {
  if (!/^-?\d*\.?\d*$/.test(raw)) return raw;
  const sign = raw.startsWith("-") ? "-" : "";
  const [integerPart, decimalPart] = raw.replace("-", "").split(".");
  const groupedInteger = integerPart ? integerFormatter.format(BigInt(integerPart)) : "";
  return sign + groupedInteger + (decimalPart === undefined ? "" : decimalSeparator + decimalPart);
};

const getCaretPosition = (text: string, count: number) => {
  const chars = [...text];
  const index = chars.findIndex((_, i) => chars.slice(0, i).filter(x => x !== groupSeparator).length === count);
  return index === -1 ? text.length : index;
};

const displayValue = computed({
  get: () => {
    const value = internalValue.value;
    if (!shouldFormat.value || value === undefined || value === "") return value;
    if (isFocused.value) return liveText.value;
    return Number.isFinite(Number(value)) ? numberFormatter.value.format(Number(value)) : value;
  },
  set: value => {
    if (shouldFormat.value) return;
    internalValue.value = value;
  },
});

const onFocus = () => {
  liveText.value = internalValue.value === undefined ? "" : formatLive(String(internalValue.value));
  isFocused.value = true;
};

defineExpose({
  focus: () => inputElement.value?.focus(),
});

watch(
  () => props.modelValue,
  value => {
    internalValue.value = value;
  },
);

watch(internalValue, value => {
  emit("update:modelValue", value);
});

const validateInput = (event: Event) => {
  if (props.type !== "number") return;

  const input = event.target as HTMLInputElement;
  const value = shouldFormat.value
    ? input.value.split(groupSeparator).join("").replace(decimalSeparator, ".")
    : input.value;
  const caretCount = input.value.slice(0, input.selectionStart ?? input.value.length).split(groupSeparator).join("").length;
  const resetInput = () => {
    input.value = shouldFormat.value ? formatLive(String(internalValue.value ?? 0)) : String(internalValue.value ?? 0);
    liveText.value = input.value;
  };
  const numberPattern = props.allowNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;
  const completeNumberPattern = props.allowNegative
    ? /^-?(?:\d+\.?\d*|\.\d+)$/
    : /^(?:\d+\.?\d*|\.\d+)$/;

  if (!value) {
    if (props.allowEmpty) {
      internalValue.value = undefined;
      liveText.value = "";
    } else {
      internalValue.value = 0;
      input.value = "0";
      liveText.value = "0";
    }
    return;
  }

  if (!numberPattern.test(value)) {
    resetInput();
    return;
  }

  if (props.decimals !== undefined && (props.decimals === 0 ? value.includes(".") : (value.split(".")[1]?.length ?? 0) > props.decimals)) {
    resetInput();
    return;
  }

  internalValue.value = completeNumberPattern.test(value)
    ? Number(value)
    : value;

  if (shouldFormat.value) {
    input.value = formatLive(value);
    liveText.value = input.value;
    const caretPosition = getCaretPosition(input.value, caretCount);
    input.setSelectionRange(caretPosition, caretPosition);
  }
};
</script>