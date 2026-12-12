<script setup>
import { ref, watch, computed } from "vue";
import { usePushNotificationStore } from "@app-pushapp/views/admin/push-notification/usePushNotificationStore";

const { show } = inject("snackbar");
const pushNotificationStore = usePushNotificationStore();

// Props
const props = defineProps({
  fields: {
    type: Array,
    required: true,
  },
  dynamicPrefixes: {
    type: Array,
    default: () => ["data"],
  },
});

// Emits
const modelValue = defineModel({ default: () => ({}) });

// Internal reactive state for dynamic keys (per prefix)
const internalDynamic = ref({});
const uploadingKey = ref("");
const fileInputRefs = ref({});

// Build dynamic regex matchers
const regexList = computed(() =>
  props.dynamicPrefixes.map((prefix) => ({
    prefix,
    regex: new RegExp(`{{\\s*${prefix}\\.([a-zA-Z0-9_]+)\\s*}}`, "g"),
  }))
);

const fieldAsText = (val) => {
  if (val == null) return "";
  if (Array.isArray(val)) return val.map((v) => (v == null ? "" : String(v))).join(" ");
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
};

// Extract keys from fields for each dynamic prefix
watch(
  () => props.fields.map((f) => f.value),
  (fieldValues) => {
    const updatedDynamic = {};

    for (const { prefix, regex } of regexList.value) {
      const keys = new Set();

      for (const raw of fieldValues) {
        const val = fieldAsText(raw);
        let match;
        while ((match = regex.exec(val)) !== null) {
          keys.add(match[1]);
        }
        regex.lastIndex = 0;
      }

      const current = internalDynamic.value?.[prefix] ?? {};
      const result = {};

      for (const key of keys) {
        result[key] = current[key] ?? "";
      }

      updatedDynamic[prefix] = result;
    }

    internalDynamic.value = updatedDynamic;
  },
  { immediate: true }
);

// internalDynamic → modelValue sync
watch(
  internalDynamic,
  (val) => {
    const newValue = { ...(modelValue.value || {}) };

    let changed = false;
    for (const prefix of props.dynamicPrefixes) {
      const current = newValue[prefix] || {};
      const next = val[prefix] || {};

      if (JSON.stringify(current) !== JSON.stringify(next)) {
        newValue[prefix] = { ...next };
        changed = true;
      }
    }

    if (changed) {
      modelValue.value = newValue;
    }
  },
  { deep: true }
);

// modelValue → internalDynamic sync
watch(
  modelValue,
  (val) => {
    const copy = {};
    let changed = false;

    for (const prefix of props.dynamicPrefixes) {
      const fromModel = val?.[prefix] || {};
      const fromInternal = internalDynamic.value[prefix] || {};

      if (JSON.stringify(fromModel) !== JSON.stringify(fromInternal)) {
        copy[prefix] = { ...fromModel };
        changed = true;
      } else {
        copy[prefix] = fromInternal;
      }
    }

    if (changed) {
      internalDynamic.value = copy;
    }
  },
  { immediate: true }
);

// Combined rows: dynamic + predefined
const tableRows = computed(() => {
  const all = {};

  // Predefined prefixes (everything that's not dynamic)
  for (const [prefix, group] of Object.entries(modelValue.value ?? {})) {
    if (!props.dynamicPrefixes.includes(prefix)) {
      for (const [key, val] of Object.entries(group)) {
        all[`${prefix}.${key}`] = val;
      }
    }
  }

  // Dynamic fields
  for (const prefix of props.dynamicPrefixes) {
    const group = internalDynamic.value?.[prefix] ?? {};
    for (const [key, val] of Object.entries(group)) {
      all[`${prefix}.${key}`] = val;
    }
  }

  return all;
});

// Updates when user changes a value in the table
const updateValue = (fullKey, value) => {
  const [prefix, key] = fullKey.split(".");

  if (!modelValue.value) modelValue.value = {};

  if (props.dynamicPrefixes.includes(prefix)) {
    internalDynamic.value[prefix] = {
      ...(internalDynamic.value[prefix] || {}),
      [key]: value,
    };
  } else {
    modelValue.value[prefix] = {
      ...(modelValue.value[prefix] || {}),
      [key]: value,
    };
  }
};

const isEventKey = (fullKey) => String(fullKey || "").startsWith("event.");

const setFileInputRef = (fullKey, el) => {
  if (el) fileInputRefs.value[fullKey] = el;
};

const triggerUpload = (fullKey) => {
  fileInputRefs.value[fullKey]?.click?.();
};

const onEventImageUpload = async (fullKey, event) => {
  const file = event?.target?.files?.[0];
  if (!file) return;
  try {
    uploadingKey.value = fullKey;
    const formData = new FormData();
    formData.append("docs", file);
    const res = await pushNotificationStore.uploadDoc(formData);
    const url = res?.data?.remoteDetails?.Location || "";
    if (url) updateValue(fullKey, url);
  } catch (error) {
    console.error("event image upload failed", error);
    show?.({ message: "Failed to upload image. Please try again.", color: "error" });
  } finally {
    uploadingKey.value = "";
    if (event?.target) event.target.value = null;
  }
};

const escapedInstruction =
  `please use {{data.<variable_name>}}, {{profile.<variable_name>}} or {{event.<variable_name>}} for custom variables in your template`
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
</script>

<template>
  <VTable v-if="Object.keys(tableRows).length">
    <thead>
      <tr>
        <th>Key</th>
        <th>Value</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(value, fullKey) in tableRows" :key="fullKey">
        <td>{{ fullKey }}</td>
        <td>
          <div class="d-flex align-center ga-2 flex-wrap">
            <VTextField
              :model-value="value"
              @update:model-value="updateValue(fullKey, $event)"
              :placeholder="`Value for ${fullKey}`"
              dense
              hide-details
              class="flex-grow-1"
              style="min-width: 180px"
            />
            <template v-if="isEventKey(fullKey)">
              <input
                :ref="(el) => setFileInputRef(fullKey, el)"
                type="file"
                accept="image/*"
                class="d-none"
                @change="onEventImageUpload(fullKey, $event)"
              />
              <VBtn
                size="small"
                variant="text"
                color="primary"
                icon
                :loading="uploadingKey === fullKey"
                @click="triggerUpload(fullKey)"
              >
                <VIcon icon="mdi-upload" />
                <VTooltip activator="parent" location="top">Upload Image</VTooltip>
              </VBtn>
            </template>
          </div>
        </td>
      </tr>
    </tbody>
  </VTable>
  <div v-else v-html="escapedInstruction" />
</template>
