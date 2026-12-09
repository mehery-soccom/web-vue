<script setup>
import { ref, computed, watch } from "vue";

const props = defineProps({
  modelValue: { type: Boolean, required: true },
  devices: { type: Array, default: () => [] },
});
const emit = defineEmits(["update:modelValue"]);

const showInactive = ref(false);
const expanded = ref({});

// device_status is the mirrored lifecycle state; fall back to the boolean for older devices
const isActive = (d) => (d.device_status ? d.device_status === "ACTIVE" : !!d.status);
const statusLabel = (d) => (d.device_status || (d.status ? "ACTIVE" : "INACTIVE")).toLowerCase().replace(/^./, (c) => c.toUpperCase());

const visibleDevices = computed(() => (showInactive.value ? props.devices : props.devices.filter(isActive)));

// date + hh:mm only (same format as the profile page)
const fmt = (ms) =>
  ms
    ? new Date(Number(ms)).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "-";

const formatKey = (key) => key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const infoRows = (d) => Object.entries(d.device_info || {}).filter(([, v]) => v !== null && v !== "");

// the 1st card opens by default whenever the drawer opens
watch(
  () => props.modelValue,
  (open) => {
    if (open) expanded.value = { 0: true };
  },
);
</script>

<template>
  <VNavigationDrawer
    temporary
    :width="480"
    location="end"
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <AppDrawerHeaderSection title="List of Devices" @cancel="emit('update:modelValue', false)" />

    <div class="pa-4">
      <div class="d-flex justify-end">
        <VCheckbox v-model="showInactive" label="Show Inactive" density="compact" hide-details />
      </div>

      <div v-if="!visibleDevices.length" class="text-disabled text-center py-6">No devices to show.</div>

      <VCard
        v-for="(d, i) in visibleDevices"
        :key="d._id || `${d.device_id}-${d.channel_id}-${i}`"
        variant="outlined"
        class="mt-4"
      >
        <div class="d-flex align-center justify-space-between pa-4 cursor-pointer" @click="expanded[i] = !expanded[i]">
          <div class="text-break">
            <strong>Device ID:</strong>
            <div class="text-caption">{{ d.device_id }}</div>
          </div>
          <VIcon :icon="expanded[i] ? 'tabler-chevron-up' : 'tabler-chevron-down'" />
        </div>

        <VCardText v-show="expanded[i]" class="pt-0">
          <div class="device-row"><span class="label">Platform:</span><span>{{ d.platform || "-" }}</span></div>
          <div class="device-row"><span class="label">Channel:</span><span>{{ d.channel_id || "-" }}</span></div>
          <div class="device-row"><span class="label">Session:</span><span class="text-break">{{ d.session_id || "-" }}</span></div>
          <div class="device-row"><span class="label">User:</span><span class="text-break">{{ d.user_id || "-" }}</span></div>
          <div class="device-row"><span class="label">Contact Id:</span><span class="text-break">{{ d.contact_id || "-" }}</span></div>
          <div class="device-row">
            <span class="label">Created At:</span>
            <span>{{ fmt(d.createTime?.stamp || d.status_times?.active_at) }}</span>
          </div>
          <div class="device-row">
            <span class="label">Status:</span>
            <span :class="isActive(d) ? 'text-success' : 'text-warning'">{{ statusLabel(d) }}</span>
          </div>
          <div class="device-row">
            <span class="label">Was 1st active on:</span><span>{{ fmt(d.status_times?.active_at ?? d.createTime?.stamp) }}</span>
          </div>
          <div v-if="d.status_times?.inactive_at" class="device-row">
            <span class="label">Was marked inactive on:</span><span>{{ fmt(d.status_times.inactive_at) }}</span>
          </div>
          <div v-if="d.status_times?.uninstalled_at" class="device-row">
            <span class="label">Was marked Uninstalled on:</span><span>{{ fmt(d.status_times.uninstalled_at) }}</span>
          </div>
          <div v-if="d.status_times?.reactivated_at" class="device-row">
            <span class="label">Was reactivated on:</span><span>{{ fmt(d.status_times.reactivated_at) }}</span>
          </div>

          <template v-if="infoRows(d).length">
            <VDivider class="my-3" />
            <div class="text-overline text-primary mb-1">Device Info</div>
            <div v-for="[key, val] in infoRows(d)" :key="key" class="device-row">
              <span class="label">{{ formatKey(key) }}:</span><span class="text-break">{{ val }}</span>
            </div>
          </template>
        </VCardText>
      </VCard>
    </div>
  </VNavigationDrawer>
</template>

<style scoped>
.device-row {
  display: flex;
  gap: 12px;
  padding: 3px 0;
  font-size: 0.875rem;
}
.device-row .label {
  flex: 0 0 42%;
  color: rgba(var(--v-theme-on-surface), 0.7);
}
</style>
