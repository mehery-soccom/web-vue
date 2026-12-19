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
  promising_new_hv: "#4285F4",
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
  { title: "Promising New - HV", value: "promising_new_hv" },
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
        return { to, count: null, pct: "-", empty: true };
      }
      const count = users[`${id}:${to}`] || 0;
      const total = fromTotals[id] || 0;
      return {
        to,
        count,
        pct: total ? formatPct((count / total) * 100) : "0%",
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

      <div class="border rounded overflow-auto">
        <VTable density="comfortable" class="cohort-matrix">
          <thead>
            <tr>
              <th class="cohort-matrix__sticky">From / To</th>
              <th
                v-for="to in transitionMatrix.columns"
                :key="to"
                class="text-end text-no-wrap"
              >
                {{ cohortName(to) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in transitionMatrix.rows" :key="row.id">
              <td class="cohort-matrix__sticky text-no-wrap">
                <span
                  class="cohort-matrix__dot"
                  :style="{ backgroundColor: cohortColor(row.id) }"
                />
                <span class="font-weight-medium">{{ cohortName(row.id) }}</span>
              </td>
              <td
                v-for="cell in row.cells"
                :key="cell.to"
                class="text-end"
                :class="{
                  'cohort-matrix__cell--selected': isSelected(row.id, cell.to),
                  'cohort-matrix__cell--clickable': !readonly,
                  'text-disabled': cell.empty,
                }"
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
.cohort-matrix__sticky {
  position: sticky;
  left: 0;
  z-index: 1;
  background: rgb(var(--v-theme-surface));
}

.cohort-matrix__cell {
  display: inline-block;
  min-width: 3.5rem;
}

.cohort-matrix__cell--clickable {
  cursor: pointer;
}

.cohort-matrix__cell--clickable:hover {
  background: rgba(var(--v-theme-primary), 0.08);
}

.cohort-matrix__cell--selected {
  background: rgba(var(--v-theme-primary), 0.16);
  font-weight: 600;
}

.cohort-matrix__dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 8px;
  border-radius: 50%;
}
</style>
