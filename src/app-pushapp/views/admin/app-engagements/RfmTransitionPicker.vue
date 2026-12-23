<script setup>
import DataService from "@/@common/services/DataService";
import { requiredValidator } from "@app-pushapp/@core/utils/validators";
import { fmtNum } from "@app-pushapp/@core/utils/formatters";

const props = defineProps({
  modelValue: {
    type: Object,
    default: () => ({ from: null, to: null, window: 7 }),
  },
  readonly: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue"]);
const { show } = inject("snackbar");

const WINDOW_OPTIONS = [
  { title: "Last 7 days", value: 7 },
  { title: "Last 30 days", value: 30 },
  { title: "Last 60 days", value: 60 },
  { title: "Last 90 days", value: 90 },
];

const COHORT_COLORS = {
  champions: "#28C76F",
  engaged_champions: "#00BAD1",
  steady_core: "#7367F0",
  frequent_low_basket: "#FF9F43",
  promising_new: "#82B1FF",
  engaged_non_buyers: "#A66BFF",
  high_value_at_risk: "#FF4C51",
  lapsing_regulars: "#F4B400",
  one_and_done: "#8D6E63",
  dormant: "#9E9E9E",
};

const FALLBACK_COLORS = Object.values(COHORT_COLORS);

const DEFAULT_COHORT_OPTIONS = [
  { title: "Champions", value: "champions" },
  { title: "Engaged Champions", value: "engaged_champions" },
  { title: "Steady Core", value: "steady_core" },
  { title: "Frequent Low-Basket", value: "frequent_low_basket" },
  { title: "Promising New", value: "promising_new" },
  { title: "Engaged Non-Buyers", value: "engaged_non_buyers" },
  { title: "High-Value At Risk", value: "high_value_at_risk" },
  { title: "Lapsing Regulars", value: "lapsing_regulars" },
  { title: "One-and-Done", value: "one_and_done" },
  { title: "Dormant", value: "dormant" },
];

const form = reactive({
  from: props.modelValue?.from ?? null,
  to: props.modelValue?.to ?? null,
  window: props.modelValue?.window ?? 7,
});

const formRef = ref(null);
const sankeyData = ref(null);
const isLoading = ref(false);
let sankeyAbort = null;

const humanize = (id = "") =>
  String(id)
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

const cohortColor = (id, index = 0) =>
  COHORT_COLORS[id] || FALLBACK_COLORS[index % FALLBACK_COLORS.length];

const isAborted = (error) =>
  error?.code === "ERR_CANCELED" ||
  error?.name === "CanceledError" ||
  error?.name === "AbortError";

const cohortNames = computed(() => {
  const names = {};
  DEFAULT_COHORT_OPTIONS.forEach((c) => {
    names[c.value] = c.title;
  });
  (sankeyData.value?.cohorts || []).forEach((c) => {
    if (c?.id && c?.name) names[c.id] = c.name;
  });
  return names;
});

const cohortName = (id) => cohortNames.value[id] || humanize(id);

const cohortOptions = computed(() => {
  const fromApi = Object.keys(cohortNames.value).map((value) => ({
    title: cohortNames.value[value],
    value,
  }));
  return fromApi.length ? fromApi : DEFAULT_COHORT_OPTIONS;
});

const formatPct = (value) => `${Number((Number(value) || 0).toFixed(1))}%`;

const headerLines = (id) => {
  const name = cohortName(id);
  const parts = String(name)
    .replace(/\s*-\s*/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length <= 1) return [name];
  if (parts.length === 2) return parts;
  const mid = Math.ceil(parts.length / 2);
  return [parts.slice(0, mid).join(" "), parts.slice(mid).join(" ")];
};

const HEAT_COLORS = [
  "#E3F2FD",
  "#BBDEFB",
  "#90CAF9",
  "#64B5F6",
  "#42A5F5",
  "#2196F3",
  "#1E88E5",
  "#1976D2",
  "#1565C0",
  "#0D47A1",
];

const cellHeatStyle = (cell) => {
  if (cell?.empty || cell?.pctValue == null) return {};
  const value = Math.max(0, Math.min(100, Number(cell.pctValue) || 0));
  const bucket = value >= 100 ? 9 : Math.floor(value / 10);
  return {
    backgroundColor: HEAT_COLORS[bucket],
    color: bucket >= 5 ? "#fff" : "#0D47A1",
  };
};

const transitionMatrix = computed(() => {
  const ids = DEFAULT_COHORT_OPTIONS.map((c) => c.value);
  const transitions = sankeyData.value?.transitions || [];
  const fromTotals = {};
  const users = {};

  transitions.forEach(({ from, to, users: count }) => {
    const value = Number(count) || 0;
    fromTotals[from] = (fromTotals[from] || 0) + value;
    users[`${from}:${to}`] = (users[`${from}:${to}`] || 0) + value;
  });

  const columns = ids;
  const rows = ids.map((id) => ({
    id,
    cells: columns.map((to) => {
      const hasData = Object.prototype.hasOwnProperty.call(
        users,
        `${id}:${to}`,
      );
      if (!hasData) {
        return { to, count: null, pct: "-", pctValue: null, empty: true };
      }
      const count = users[`${id}:${to}`] || 0;
      const total = fromTotals[id] || 0;
      const pctValue = total ? (count / total) * 100 : 0;
      return {
        to,
        count,
        pct: formatPct(pctValue),
        pctValue,
        empty: false,
      };
    }),
  }));

  return { columns, rows };
});

const syncOut = () => {
  const next = {
    from: form.from ?? null,
    to: form.to ?? null,
    window: form.window ?? 7,
  };
  if (props.modelValue && typeof props.modelValue === "object") {
    Object.assign(props.modelValue, next);
  }
  emit("update:modelValue", next);
};

watch(
  () => props.modelValue,
  (val) => {
    form.from = val?.from ?? null;
    form.to = val?.to ?? null;
    form.window = val?.window ?? 7;
  },
  { deep: true },
);

watch(form, syncOut, { deep: true });

const loadSankey = async () => {
  sankeyAbort?.abort();
  const controller = new AbortController();
  sankeyAbort = controller;
  isLoading.value = true;
  try {
    const res = await DataService.axios.get("/api/v1/analytics/rfm/sankey", {
      params: { window: form.window || 7 },
      signal: controller.signal,
    });
    sankeyData.value = res?.data?.data || null;
  } catch (error) {
    if (isAborted(error)) return;
    sankeyData.value = null;
    const apiErr = error.response?.data;
    show({
      message:
        apiErr?.error?.message ||
        apiErr?.message ||
        "Failed to load cohort transitions",
      color: "error",
    });
  } finally {
    if (sankeyAbort === controller) isLoading.value = false;
  }
};

watch(
  () => form.window,
  () => {
    loadSankey();
  },
);

const selectTransition = (from, to) => {
  if (props.readonly) return;
  form.from = from;
  form.to = to;
};

const isSelected = (from, to) => form.from === from && form.to === to;

const isValid = async () => {
  const result = await formRef.value?.validate();
  return !!result?.valid;
};

onMounted(loadSankey);
onBeforeUnmount(() => sankeyAbort?.abort());

defineExpose({ isValid });
</script>

<template>
  <div class="rfm-transition-picker">
    <VForm ref="formRef">
      <div class="rfm-transition-picker__fields border rounded pa-4">
        <VRow dense>
          <VCol cols="12" md="4">
            <AppSelect
              v-model="form.from"
              :items="cohortOptions"
              label="From Cohort"
              placeholder="Select cohort"
              :rules="[requiredValidator]"
              :readonly="readonly"
              :disabled="readonly"
            />
          </VCol>
          <VCol cols="12" md="4">
            <AppSelect
              v-model="form.to"
              :items="cohortOptions"
              label="To Cohort"
              placeholder="Select cohort"
              :rules="[requiredValidator]"
              :readonly="readonly"
              :disabled="readonly"
            />
          </VCol>
          <VCol cols="12" md="4">
            <AppSelect
              v-model="form.window"
              :items="WINDOW_OPTIONS"
              label="Window"
              :rules="[requiredValidator]"
              :readonly="readonly"
              :disabled="readonly"
            />
          </VCol>
        </VRow>
      </div>
    </VForm>

    <div class="mt-6">
      <div class="d-flex align-center justify-space-between mb-3">
        <div>
          <div class="text-body-1 font-weight-medium">Transition Matrix</div>
          <div class="text-caption text-medium-emphasis">
            Click a cell to autofill From / To cohorts
          </div>
        </div>
        <VProgressCircular v-if="isLoading" indeterminate size="22" width="2" />
      </div>

      <div class="border rounded cohort-matrix-wrap">
        <VTable density="compact" class="cohort-matrix">
          <thead>
            <tr>
              <th class="cohort-matrix__label">From / To</th>
              <th
                v-for="to in transitionMatrix.columns"
                :key="to"
                class="cohort-matrix__head"
              >
                <span
                  v-for="(line, idx) in headerLines(to)"
                  :key="`${to}-${idx}`"
                  class="cohort-matrix__head-line"
                >
                  {{ line }}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in transitionMatrix.rows" :key="row.id">
              <td class="cohort-matrix__label">
                <span
                  class="cohort-matrix__dot"
                  :style="{ backgroundColor: cohortColor(row.id) }"
                />
                <span class="font-weight-medium">{{ cohortName(row.id) }}</span>
              </td>
              <td
                v-for="cell in row.cells"
                :key="cell.to"
                class="cohort-matrix__value"
                :class="{
                  'cohort-matrix__cell--selected': isSelected(row.id, cell.to),
                  'cohort-matrix__cell--clickable': !readonly,
                  'text-disabled': cell.empty,
                }"
                :style="cellHeatStyle(cell)"
                @click="selectTransition(row.id, cell.to)"
              >
                <span class="cohort-matrix__cell">
                  {{ cell.pct }}
                  <VTooltip activator="parent" location="top">
                    {{ cohortName(row.id) }} → {{ cohortName(cell.to) }}:
                    {{ cell.empty ? "no data" : `${fmtNum(cell.count)} users` }}
                  </VTooltip>
                </span>
              </td>
            </tr>
          </tbody>
        </VTable>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cohort-matrix-wrap {
  overflow: hidden;
  width: 100%;
}

.cohort-matrix {
  width: 100%;
}

.cohort-matrix :deep(table) {
  table-layout: fixed;
  width: 100%;
}

.cohort-matrix__label {
  width: 14%;
  white-space: normal;
  line-height: 1.2;
  font-size: 12px;
  vertical-align: middle;
}

.cohort-matrix__head,
.cohort-matrix__value {
  width: 8.6%;
  text-align: center !important;
  padding-inline: 4px !important;
}

.cohort-matrix__head {
  vertical-align: middle;
  white-space: normal;
  line-height: 1.15;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: #1565c0;
}

.cohort-matrix__head-line {
  display: block;
}

.cohort-matrix__value {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.cohort-matrix__cell {
  display: inline-block;
}

.cohort-matrix__cell--clickable {
  cursor: pointer;
}

.cohort-matrix__cell--clickable:hover {
  filter: brightness(0.96);
}

.cohort-matrix__cell--selected {
  box-shadow:
    inset 0 0 0 2px #fff,
    inset 0 0 0 4px #0d47a1;
  font-weight: 700;
  position: relative;
  z-index: 1;
}

.cohort-matrix__dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 50%;
  vertical-align: middle;
}
</style>
