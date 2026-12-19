<script setup>
import { reactive, ref } from "vue";
import FilterBuilder from "./FilterBuilder.vue";
import AbTestingDetails from "./AbTestingDetails.vue";
import AudienceCountCheck from "./AudienceCountCheck.vue";
import RfmTransitionPicker from "./RfmTransitionPicker.vue";
import { useAppEngagements } from "./useAppEngagements";
const { show } = inject("snackbar");

const createInitialRfmTransition = () => ({
  from: null,
  to: null,
  window: 7,
});

const props = defineProps({
  modelValue: { type: Object, required: true },
  filter: { type: Object, required: true },
  abTesting: { type: Object, required: false },
  rfmTransition: {
    type: Object,
    default: () => ({ from: null, to: null, window: 7 }),
  },
  readonly: { type: Boolean, default: false },
});
const emit = defineEmits([
  "update:modelValue",
  "update:filter",
  "update:abTesting",
  "update:rfmTransition",
]);
const { localCache } = useAppEngagements();

// Clone object for internal form usage
const form = reactive(JSON.parse(JSON.stringify(props.modelValue)));
const filterLocal = reactive(JSON.parse(JSON.stringify(props.filter)));
const abTestingLocal = reactive(JSON.parse(JSON.stringify(props.abTesting)));
const rfmTransitionLocal = reactive(
  JSON.parse(
    JSON.stringify(props.rfmTransition || createInitialRfmTransition()),
  ),
);
const isSyncingAudienceMode = ref(false);

const createInitialFilter = (mode = "filter") => ({
  type: "group",
  conjunction: "and",
  children: [
    {
      _id: crypto.randomUUID(),
      type: "filter",
      filterType: mode === "cohort" ? "cohort" : null,
      field: null,
      operator: null,
      value: null,
      freqOperator: null,
      freqCount: null,
      freqPeriod: null,
      scannedEvents: null,
    },
  ],
});

const collectFilterTypes = (node, types = []) => {
  if (!node) return types;
  if (node.type === "filter") types.push(node.filterType);
  if (Array.isArray(node.children)) {
    node.children.forEach((child) => collectFilterTypes(child, types));
  }
  return types;
};

const getAudienceModeFromFilter = (filterNode) => {
  const selectedTypes = collectFilterTypes(filterNode).filter(Boolean);
  if (selectedTypes.length && selectedTypes.every((type) => type === "cohort")) {
    return "cohort";
  }
  return "filter";
};

const getAudienceMode = () => {
  if (props.rfmTransition?.from || props.rfmTransition?.to) return "rfm";
  return getAudienceModeFromFilter(props.filter);
};

const audienceMode = ref(getAudienceMode());

const resetFilter = (mode) => {
  Object.assign(filterLocal, createInitialFilter(mode));
};

const resetRfmTransition = () => {
  Object.assign(rfmTransitionLocal, createInitialRfmTransition());
};

// Watch & sync
watch(
  () => props.modelValue,
  (val) => Object.assign(form, val),
  { deep: true },
);
watch(
  () => props.filter,
  (val) => {
    Object.assign(filterLocal, val);
    if (audienceMode.value === "rfm") return;
    isSyncingAudienceMode.value = true;
    audienceMode.value = getAudienceModeFromFilter(val);
    isSyncingAudienceMode.value = false;
  },
  { deep: true },
);
watch(
  () => props.abTesting,
  (val) => Object.assign(abTestingLocal, val),
  { deep: true },
);
watch(
  () => props.rfmTransition,
  (val) => {
    Object.assign(rfmTransitionLocal, val || createInitialRfmTransition());
    if (val?.from || val?.to) {
      isSyncingAudienceMode.value = true;
      audienceMode.value = "rfm";
      isSyncingAudienceMode.value = false;
    }
  },
  { deep: true },
);

// Watch & sync
watch(form, (val) => emit("update:modelValue", val), { deep: true });
watch(filterLocal, (val) => emit("update:filter", val), { deep: true });
watch(abTestingLocal, (val) => emit("update:abTesting", val), { deep: true });
const syncRfmTransition = (val = rfmTransitionLocal) => {
  emit("update:rfmTransition", {
    from: val?.from ?? null,
    to: val?.to ?? null,
    window: val?.window ?? 7,
  });
};

watch(rfmTransitionLocal, (val) => syncRfmTransition(val), { deep: true });

const onRfmTransitionUpdate = (val) => {
  Object.assign(rfmTransitionLocal, {
    from: val?.from ?? null,
    to: val?.to ?? null,
    window: val?.window ?? 7,
  });
  syncRfmTransition(rfmTransitionLocal);
};
watch(audienceMode, (newMode, oldMode) => {
  if (isSyncingAudienceMode.value || newMode === oldMode) return;

  if (newMode === "rfm") {
    resetFilter("filter");
    if (!rfmTransitionLocal.window) rfmTransitionLocal.window = 7;
    return;
  }

  if (oldMode === "rfm") {
    resetRfmTransition();
  }

  const switchedBetweenAudienceModes =
    (oldMode === "cohort" && newMode === "filter") ||
    (oldMode === "filter" && newMode === "cohort") ||
    oldMode === "rfm";

  if (switchedBetweenAudienceModes) resetFilter(newMode);
});

const filterRef = ref(null);
const rfmTransitionRef = ref(null);
const abTestingRef = ref(null);

const userSetOptions = [
  { title: "All Users", value: "All Users" },
  //   { title: "Segments", value: "Segments" },
];
const segmentConditionOptions = [
  { title: "any of these segments (Union)", value: "any" },
  { title: "all of these segments (Intersection)", value: "all" },
];
const segmentsOptions = [
  { title: "Segment 1", value: "1" },
  { title: "Segment 2", value: "2" },
];

function findCohortFilter(node) {
  if (!node) return null;
  if (node.type === "filter" && node.filterType === "cohort") return node;
  if (node.type === "group") {
    for (const child of node.children || []) {
      const found = findCohortFilter(child);
      if (found) return found;
    }
  }
  return null;
}

function validateFilterStructure(
  node,
  parentConjunction = null,
  isRoot = true,
) {
  if (!node) throw new Error("Empty filter node");

  if (node.type === "group") {
    const { conjunction, children } = node;
    if (!Array.isArray(children) || children.length === 0) {
      throw new Error("Group must have children");
    }

    // Check: If group has multiple event filters as direct children, it must be OR
    // const directEventChildren = children.filter(
    //   (c) =>
    //     c.type === "filter" && ["event", "customEvent"].includes(c.filterType),
    // );
    // if (directEventChildren.length > 1 && conjunction !== "or") {
    //   throw new Error(
    //     "Groups containing multiple event filters must use 'or' conjunction",
    //   );
    // }

    // // If root AND: cannot directly contain more than one event filter
    // if (isRoot && conjunction === "and" && directEventChildren.length > 1) {
    //   throw new Error(
    //     "Root AND group cannot contain multiple event filters directly",
    //   );
    // }

    // // Root must contain one event filter atleast
    // if (isRoot && directEventChildren.length == 0) {
    //   // throw new Error("Root group must have an event filter");
    //   const cohortFilter = findCohortFilter(node);
    //   if (!cohortFilter)
    //     throw new Error("Root group must have an event or system event filter");

    //   const cohortId = cohortFilter.field;
    //   const cohort = localCache.activeCohorts?.find(
    //     (c) => c.value === cohortId,
    //   );
    //   const hasSystemEvent = cohort?.filter?.children?.some(
    //     (c) =>
    //       c.type === "filter" &&
    //       ["event", "customEvent"].includes(c.filterType),
    //   );
    //   // console.log("cohorts", cohortFilter, cohortFilter.field, cohort, localCache)

    //   if (!hasSystemEvent)
    //     throw new Error(
    //       "Selected cohort must contain at least one event filter",
    //     );
    // }

    // Recurse into children
    children.forEach((child) =>
      validateFilterStructure(child, conjunction, false),
    );
    return true;
  }

  if (node.type === "filter") {
    // No special checks here — but could enforce supported filterTypes
    if (
      ![
        "event",
        "customEvent",
        "attribute",
        "computedSystemAttribute",
        "additionalInfo",
        "slice",
        "cohort",
        "eventData",
      ].includes(node.filterType)
    ) {
      throw new Error(`Unsupported filterType: ${node.filterType}`);
    }
    return true;
  }

  throw new Error(`Unsupported node type: ${node.type}`);
}

const isValid = async () => {
  if (audienceMode.value === "rfm") {
    const rfmValid = await rfmTransitionRef.value?.isValid();
    const abValid = (await abTestingRef.value?.isValid()) ?? true;
    if (!rfmValid) {
      show({
        message: "Select From Cohort, To Cohort, and Window",
        color: "error",
      });
    }
    return !!(rfmValid && abValid);
  }

  let sections = await Promise.allSettled([
    filterRef.value?.isValid(),
    abTestingRef.value?.isValid() || true,
  ]);
  let sectionsValid = sections.every((r) => !!r.value);

  let filterStructureValid = true;
  try {
    validateFilterStructure(filterLocal);
  } catch (error) {
    filterStructureValid = false;
    show({ message: error.message, color: "error" });
  }

  return sectionsValid && filterStructureValid;
};

const validateAudienceFilter = async () => {
  if (audienceMode.value === "rfm") return true;
  const filtervalid = await filterRef.value?.isValid();
  let filterStructureValid = true;
  try {
    validateFilterStructure(filterLocal);
  } catch (error) {
    filterStructureValid = false;
    show({ message: error.message, color: "error" });
  }
  return !!(filtervalid && filterStructureValid);
};

defineExpose({
  isValid,
  audienceMode,
  getRfmTransition: () => ({
    from: rfmTransitionLocal.from ?? null,
    to: rfmTransitionLocal.to ?? null,
    window: rfmTransitionLocal.window ?? 7,
  }),
});
</script>

<template>
  <VCard class="pa-6 audience">
    <!-- <h3 class="mb-2">Segments</h3>
    <p class="text-caption mb-4">
      Select whether you want to target all users or specific segments
    </p>

    <VRow dense>
      <VCol cols="12" md="4">
        <AppSelect
          v-model="form.userSet"
          :items="userSetOptions"
          label="User Set"
          class="flex-grow-1 tiny-input"
        />
      </VCol>

      <template v-if="form.userSet === 'Segments'">
        <VCol cols="12" md="8"></VCol>

        <VCol cols="12" md="4">
          <AppSelect
            v-model="form.segmentCondition"
            :items="segmentConditionOptions"
            label="Include users who are in"
          />
        </VCol>

        <VCol cols="12" md="4">
          <AppSelect
            v-model="form.segment"
            :items="segmentsOptions"
            label="Segments"
            multiple
            chips
          />
        </VCol>

        <VCol cols="12" md="4"></VCol>

        <VCol cols="4">
          <VBtn variant="text" size="small" prepend-icon="mdi-plus">
            Add excluded users
          </VBtn>
        </VCol>
      </template>
    </VRow>

    <VDivider class="my-6" /> -->

    <h3 class="mb-2">Audience</h3>
    <p class="text-caption mb-4">
      Select a cohort, configure real-time filters, or target an RFM cohort transition.
      Cohort and filter options are saved in the <strong>filter</strong> payload;
      cohort transition uses <strong>rfmTransition</strong>.
    </p>

    <VBtnToggle
      v-model="audienceMode"
      mandatory
      density="compact"
      color="primary"
      divided
      class="mb-6"
      :disabled="readonly"
    >
      <VBtn value="cohort">Select Cohort</VBtn>
      <VBtn value="filter">Real-Time Filter</VBtn>
      <VBtn value="rfm">Cohort Transition</VBtn>
    </VBtnToggle>

    <FilterBuilder
      v-if="audienceMode === 'cohort'"
      v-model="filterLocal"
      ref="filterRef"
      :readonly="readonly"
      :ignoreEventfilterType="true"
      :ignoreCustomEventfilterType="true"
      :ignoreEventDatafilterType="true"
      :ignoreSlicefilterType="true"
      :ignoreProfileAttribute="true"
      :ignoreSystemAttribute="true"
    />

    <FilterBuilder
      v-else-if="audienceMode === 'filter'"
      v-model="filterLocal"
      ref="filterRef"
      :readonly="readonly"
      :ignoreSlicefilterType="true"
      :ignoreCohortfilterType="true"
      :ignoreEventfilterType="true"
      :ignoreCustomEventfilterType="true"
      :ignoreEventDatafilterType="true"
    />

    <RfmTransitionPicker
      v-else
      ref="rfmTransitionRef"
      :model-value="rfmTransitionLocal"
      :readonly="readonly"
      @update:model-value="onRfmTransitionUpdate"
    />

    <div v-if="audienceMode !== 'rfm'" class="d-flex justify-end mt-6">
      <AudienceCountCheck
        :filter="filterLocal"
        :validate="validateAudienceFilter"
      />
    </div>

    <template v-if="abTestingLocal?.enabled">
      <VDivider class="my-6" />

      <h3 class="mb-2">A/B Testing</h3>
      <p class="text-caption mb-4">
        Test multiple versions of your template with a percentage of your
        audience
      </p>

      <AbTestingDetails v-model="abTestingLocal" ref="abTestingRef" />
    </template>
  </VCard>
</template>

<style>
.audience {
  .tiny-input .v-field__input {
    padding-top: 0 !important;
    padding-bottom: 0 !important;
    font-size: 1rem !important;
    min-height: 32px !important; /* instead of ~40px */
  }
}
</style>
