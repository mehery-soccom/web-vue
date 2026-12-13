<script setup>
import { computed, ref, watch } from "vue";

const props = defineProps({
  devices: { type: Array, default: () => [] },
});

const showInactive = defineModel("showInactive", { type: Boolean, default: true });

const isActive = (device) => (device?.device_status ? device.device_status === "ACTIVE" : !!device?.status);

const visibleDevices = computed(() =>
  showInactive.value ? props.devices : props.devices.filter(isActive),
);

const deviceKey = (device) =>
  [device?.d_id || device?._id || "", device?.device_id || "", device?.channel_id || "", device?.session_id || ""].join("|");

const selectedKey = ref(null);

watch(
  visibleDevices,
  (list) => {
    if (!list.some((device) => deviceKey(device) === selectedKey.value)) {
      selectedKey.value = list.length ? deviceKey(list[0]) : null;
    }
  },
  { immediate: true },
);

const selectedDevice = computed(
  () => visibleDevices.value.find((device) => deviceKey(device) === selectedKey.value) || null,
);

const infoOf = (device) => device?.device_info || device?.deviceInfo || {};

const textValue = (...values) => {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== "") return String(value).trim();
  }
  return "";
};

const pick = (device, keys) => {
  const info = infoOf(device);
  for (const key of keys) {
    const snake = key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
    const value = textValue(info[key], info[snake], device?.[key], device?.[snake]);
    if (value) return value;
  }
  return "";
};

const prettyOs = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^ios$/i.test(raw)) return "iOS";
  if (/^ipados$/i.test(raw)) return "iPadOS";
  if (raw === raw.toUpperCase() || raw === raw.toLowerCase()) {
    return raw.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
  }
  return raw;
};

const headline = (device) => {
  const info = infoOf(device);
  const model = textValue(info.device_model, info.deviceModel, info.device_name, info.deviceName) || "Unknown device";
  const osName = prettyOs(textValue(info.os_name, info.osName, device?.platform));
  const osVersion = textValue(info.os_version, info.osVersion);
  const os = [osName, osVersion].filter(Boolean).join(" ");
  return os ? `${model} • ${os}` : model;
};

const truncateMiddle = (value, head = 24, tail = 6) => {
  const text = String(value || "");
  if (text.length <= head + tail + 1) return text;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
};

const statusPill = (device) => {
  const status = String(device?.device_status || (device?.status ? "ACTIVE" : "INACTIVE")).toUpperCase();
  if (status === "ACTIVE") return { label: "Active", tone: "active" };
  if (status === "UNINSTALLED") return { label: "Uninstalled", tone: "uninstalled" };
  if (status === "DELINKED") return { label: "Delinked", tone: "inactive" };
  return { label: "Inactive", tone: "inactive" };
};

const formatStatusTime = (ms) => {
  const date = new Date(Number(ms));
  if (Number.isNaN(date.getTime())) return "—";
  const day = date.toLocaleString("en-GB", { day: "2-digit" });
  const month = date.toLocaleString("en-GB", { month: "short" });
  const time = date
    .toLocaleString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })
    .replace(/[\u202f\u00a0]/g, " ")
    .toLowerCase();
  return `${day} ${month}, ${time}`;
};

const millisOf = (entry) => {
  const raw = entry?.ts ?? entry?.stamp ?? entry?.at ?? entry?.changedAt ?? entry?.time;
  if (raw && typeof raw === "object") {
    if (raw.stamp) return Number(raw.stamp);
    if (raw instanceof Date) return raw.getTime();
  }
  if (typeof raw === "number") return raw > 1e12 ? raw : raw > 1e9 ? raw * 1000 : NaN;
  const parsed = new Date(raw).getTime();
  return Number.isFinite(parsed) ? parsed : NaN;
};

const SOURCE_REASONS = {
  silentcleanup: {
    INACTIVE: "No session within the inactive window",
    UNINSTALLED: "No session within the uninstall window",
  },
  silentkeepalivePing: {
    UNINSTALLED: "FCM token invalidated",
    INACTIVE: "Push target not found",
  },
  silentkeepalivePong: {
    ACTIVE: "Keepalive confirmed the install",
    returned: "Keepalive confirmed the install",
  },
  registerReactivate: {
    first: "Initial SDK registration",
    returned: "Re-installed & opened app",
  },
  register: {
    first: "Initial SDK registration",
    returned: "Re-installed & opened app",
  },
  delink: {
    DELINKED: "Device delinked from this profile",
  },
};

const TITLES = {
  first: "1st Active",
  returned: "Active (Returned)",
  active: "Active",
  INACTIVE: "Marked Inactive",
  UNINSTALLED: "Uninstalled",
  DELINKED: "Delinked",
};

const TONES = {
  first: "first",
  returned: "active",
  active: "active",
  INACTIVE: "inactive",
  UNINSTALLED: "uninstalled",
  DELINKED: "inactive",
};

const humanizeSource = (source) =>
  String(source || "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();

const fallbackEntries = (device) => {
  const times = device?.status_times || {};
  const rows = [];
  const activeAt = times.active_at ?? device?.createTime?.stamp;
  if (activeAt) rows.push({ status: "ACTIVE", ts: activeAt, source: "register" });
  if (times.inactive_at) rows.push({ status: "INACTIVE", ts: times.inactive_at, source: "silentcleanup" });
  if (times.uninstalled_at) rows.push({ status: "UNINSTALLED", ts: times.uninstalled_at, source: "silentcleanup" });
  if (times.reactivated_at) rows.push({ status: "ACTIVE", ts: times.reactivated_at, source: "registerReactivate" });
  return rows;
};

const presentHistory = (device) => {
  const provided = Array.isArray(device?.statusHistory)
    ? device.statusHistory
    : Array.isArray(device?.device_status_history)
      ? device.device_status_history
      : null;
  const source = provided?.length ? provided : fallbackEntries(device);
  const chrono = source
    .map((entry) => ({ ...entry, ms: millisOf(entry) }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => a.ms - b.ms);

  let seenActive = false;
  let wasDown = false;
  const decorated = chrono.map((entry) => {
    const status = String(entry.status || "").toUpperCase();
    let kind = status;
    if (status === "ACTIVE") {
      kind = !seenActive ? "first" : wasDown ? "returned" : "active";
      seenActive = true;
      wasDown = false;
    } else if (status === "INACTIVE" || status === "UNINSTALLED" || status === "DELINKED") {
      wasDown = true;
    }
    const reason =
      textValue(entry.reason, entry.message) ||
      SOURCE_REASONS[entry.source]?.[kind] ||
      SOURCE_REASONS[entry.source]?.[status] ||
      humanizeSource(entry.source) ||
      "Status updated";
    return {
      key: `${status}-${entry.ms}-${entry.source || ""}`,
      title: TITLES[kind] || status || "Status",
      tone: TONES[kind] || "inactive",
      reason,
      label: formatStatusTime(entry.ms),
    };
  });

  return decorated.reverse();
};

const histories = computed(() => {
  const map = new Map();
  for (const device of props.devices || []) map.set(device, presentHistory(device));
  return map;
});

const historyFor = (device) => (device ? histories.value.get(device) || [] : []);

const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

const joinPair = (left, right) => {
  const parts = [left, right].filter(Boolean);
  return parts.length ? parts.join(" • ") : "unknown";
};

const metadata = (device) => {
  if (!device) return [];
  const platform = pick(device, ["platform"]);
  const osName = pick(device, ["osName"]);
  const osVersion = pick(device, ["osVersion"]);
  const systemName = pick(device, ["systemName"]);
  const osBits = [osName ? osName.toUpperCase() : "", osVersion].filter(Boolean).join(" ");
  const platformValue = [platform, [osBits, systemName ? `(${systemName})` : ""].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(" • ");

  const model = pick(device, ["deviceModel"]);
  const manufacturer = pick(device, ["manufacturer"]);
  const deviceName = pick(device, ["deviceName"]);
  const modelBits = [model, manufacturer && manufacturer !== model ? manufacturer : ""].filter(Boolean).join(" • ");

  const appVersion = pick(device, ["appVersion"]);
  const sdk = [pick(device, ["sdkFramework"]), pick(device, ["sdkVersion"])].filter(Boolean).join(" ");
  const apiLevel = pick(device, ["apiLevel"]);
  const appValue = [appVersion, sdk ? `${sdk}${apiLevel ? ` (API ${apiLevel})` : ""}` : apiLevel ? `API ${apiLevel}` : ""]
    .filter(Boolean)
    .join(" • ");

  return [
    { label: "Platform / System", value: platformValue || "unknown" },
    { label: "Device Model & Manufacturer", value: `${modelBits || "unknown"} (Device Name: ${deviceName || "unknown"})` },
    { label: "App / SDK / API Level", value: appValue || "unknown" },
    { label: "Screen & Orientation", value: joinPair(pick(device, ["screenResolution"]), pick(device, ["orientation"])) },
    { label: "Locale & Timezone", value: joinPair(pick(device, ["locale"]), pick(device, ["timezone"])) },
    { label: "Cpu Abi", value: pick(device, ["cpuAbi"]) || "unknown" },
    { label: "Channel & Session", value: joinPair(pick(device, ["channelId", "channel"]), pick(device, ["sessionId", "session"])) },
    { label: "User & Contact Id", value: joinPair(pick(device, ["userId", "user"]), pick(device, ["contactId"])) },
    { label: "Bundle Id & Boot Time", value: joinPair(pick(device, ["bundleId"]), pick(device, ["bootTime"])) },
  ];
};

// silent keepalive: last push FCM accepted vs last time the device answered
const pingOf = (device) => ({
  sent: device?.status_times?.last_ping_sent_at || null,
  answered: device?.status_times?.last_pong_at || null,
});
const isAwaiting = (device) => {
  const { sent, answered } = pingOf(device);
  return !!sent && (!answered || answered < sent);
};
const selectedPing = computed(() => pingOf(selectedDevice.value));

const selectedHistory = computed(() => historyFor(selectedDevice.value));
const selectedMeta = computed(() => metadata(selectedDevice.value));
</script>

<template>
  <VRow>
    <VCol cols="12" md="4">
      <VCard>
        <VCardItem>
          <VCardTitle>Registered Devices</VCardTitle>
          <template #append>
            <VCheckbox
              v-model="showInactive"
              label="Inactive"
              density="compact"
              hide-details
              color="primary"
              class="inactive-toggle"
            />
          </template>
        </VCardItem>
        <VCardText class="d-flex flex-column gap-3 pt-2">
          <div v-if="!visibleDevices.length" class="text-disabled text-center py-6">No devices to show.</div>
          <button
            v-for="device in visibleDevices"
            :key="deviceKey(device)"
            type="button"
            class="device-card"
            :class="{ selected: deviceKey(device) === selectedKey }"
            @click="selectedKey = deviceKey(device)"
          >
            <div class="device-headline">{{ headline(device) }}</div>
            <div class="device-id">{{ truncateMiddle(device.device_id) }}</div>
            <div class="device-footer">
              <span class="device-transitions">{{ plural(historyFor(device).length, "status transition") }}</span>
              <span class="d-flex flex-wrap justify-end gap-1">
                <span v-if="isAwaiting(device)" class="status-pill inactive">Awaiting response</span>
                <span class="status-pill" :class="statusPill(device).tone">{{ statusPill(device).label }}</span>
              </span>
            </div>
          </button>
        </VCardText>
      </VCard>
    </VCol>

    <VCol cols="12" md="8">
      <VCard class="mb-4">
        <VCardItem>
          <div class="d-flex align-center justify-space-between w-100">
            <span class="section-kicker">Status History</span>
            <span class="text-caption text-medium-emphasis">{{ plural(selectedHistory.length, "transition") }}</span>
          </div>
        </VCardItem>
        <VCardText class="pt-0">
          <div v-if="!selectedDevice" class="text-disabled text-center py-8">Select a device.</div>
          <div v-else-if="!selectedHistory.length" class="text-disabled text-center py-8">
            No status transitions recorded for this device.
          </div>
          <div v-else class="status-timeline">
            <div v-for="(entry, index) in selectedHistory" :key="entry.key" class="tl-row">
              <div class="tl-time">
                <div>{{ entry.label }}</div>
                <div v-if="index === 0" class="tl-latest">Latest</div>
              </div>
              <div class="tl-track">
                <span class="tl-dot" :class="entry.tone" />
              </div>
              <div class="tl-body">
                <div class="tl-title" :class="entry.tone">{{ entry.title }}</div>
                <div class="tl-reason">{{ entry.reason }}</div>
              </div>
            </div>
          </div>
        </VCardText>
      </VCard>

      <VCard v-if="selectedPing.sent || selectedPing.answered" class="mb-4">
        <VCardItem>
          <VCardTitle>Silent Keep-alive</VCardTitle>
        </VCardItem>
        <VCardText class="pt-2">
          <dl class="meta-grid keepalive-grid">
            <div>
              <dt>Last ping sent</dt>
              <dd>
                {{ selectedPing.sent ? formatStatusTime(selectedPing.sent) : "—" }}
                <span v-if="isAwaiting(selectedDevice)" class="status-pill inactive">Awaiting response</span>
              </dd>
            </div>
            <div>
              <dt>Last ping answered</dt>
              <dd>{{ selectedPing.answered ? formatStatusTime(selectedPing.answered) : "No answer yet" }}</dd>
            </div>
          </dl>
        </VCardText>
      </VCard>

      <VCard>
        <VCardItem>
          <VCardTitle>Device & Session Metadata</VCardTitle>
        </VCardItem>
        <VCardText class="pt-2">
          <div v-if="!selectedDevice" class="text-disabled text-center py-6">Select a device.</div>
          <dl v-else class="meta-grid">
            <div v-for="item in selectedMeta" :key="item.label">
              <dt>{{ item.label }}</dt>
              <dd>{{ item.value }}</dd>
            </div>
          </dl>
        </VCardText>
      </VCard>
    </VCol>
  </VRow>
</template>

<style scoped>
.inactive-toggle {
  margin-inline-end: -6px;
}

.inactive-toggle :deep(.v-selection-control) {
  min-height: 32px;
}

.inactive-toggle :deep(.v-label) {
  font-size: 0.875rem;
  opacity: 0.85;
}

.device-card {
  width: 100%;
  text-align: left;
  color: inherit;
  cursor: pointer;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 10px;
  background: transparent;
  padding: 12px 14px;
}

.device-card.selected {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.12);
}

.device-headline {
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.35;
}

.device-id {
  margin-top: 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), 0.55);
}

.device-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}

.device-transitions {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), 0.5);
}

.status-pill {
  flex: 0 0 auto;
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.4;
}

.status-pill.active {
  color: rgb(var(--v-theme-success));
  background: rgba(var(--v-theme-success), 0.16);
}

.status-pill.uninstalled {
  color: rgb(var(--v-theme-error));
  background: rgba(var(--v-theme-error), 0.16);
}

.status-pill.inactive {
  color: rgba(var(--v-theme-on-surface), 0.72);
  background: rgba(var(--v-theme-on-surface), 0.08);
}

.section-kicker {
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), 0.72);
}

.status-timeline {
  display: flex;
  flex-direction: column;
}

.tl-row {
  display: grid;
  grid-template-columns: 160px 24px minmax(0, 1fr);
  column-gap: 8px;
}

.tl-time {
  padding-bottom: 18px;
  font-size: 0.8125rem;
  line-height: 1.35;
  color: rgba(var(--v-theme-on-surface), 0.72);
}

.tl-latest {
  margin-top: 2px;
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), 0.45);
}

.tl-track {
  position: relative;
  display: flex;
  justify-content: center;
}

.tl-track::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 14px;
  bottom: 0;
  width: 1px;
  transform: translateX(-50%);
  background: rgba(var(--v-theme-on-surface), 0.16);
}

.tl-row:last-child .tl-track::before {
  display: none;
}

.tl-dot {
  width: 10px;
  height: 10px;
  margin-top: 4px;
  border-radius: 50%;
  position: relative;
  z-index: 1;
  box-shadow: 0 0 0 4px rgb(var(--v-theme-surface));
}

.tl-dot.active {
  background: rgb(var(--v-theme-success));
}

.tl-dot.uninstalled {
  background: rgb(var(--v-theme-error));
}

.tl-dot.inactive {
  background: rgba(var(--v-theme-on-surface), 0.45);
}

.tl-dot.first {
  background: rgb(var(--v-theme-primary));
}

.tl-body {
  padding-bottom: 18px;
  min-width: 0;
}

.tl-title {
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.3;
}

.tl-title.active {
  color: rgb(var(--v-theme-success));
}

.tl-title.uninstalled {
  color: rgb(var(--v-theme-error));
}

.tl-title.inactive {
  color: rgba(var(--v-theme-on-surface), 0.62);
}

.tl-title.first {
  color: rgb(var(--v-theme-primary));
}

.tl-reason {
  margin-top: 2px;
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), 0.55);
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px 24px;
  margin: 0;
}

.meta-grid dt {
  margin-bottom: 4px;
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), 0.55);
}

.meta-grid dd {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

/* keep-alive card: 2 wide columns so "date + Awaiting response" stays on one line */
.meta-grid.keepalive-grid {
  grid-template-columns: repeat(2, max-content);
  column-gap: 72px;
}

.keepalive-grid dd {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  overflow-wrap: normal;
}

.keepalive-grid .status-pill {
  white-space: nowrap;
}

@media (max-width: 960px) {
  .meta-grid,
  .meta-grid.keepalive-grid {
    grid-template-columns: 1fr;
  }
}
</style>
