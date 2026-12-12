<script setup>
import { toRef } from "vue";
import DynamicForm from "@/app-pushapp/views/admin/app-engagements/form/dynamicForm.vue";
import DynamicFieldEditor from "@/app-pushapp/components/DynamicFieldEditor.vue";
import NotificationPreviewApp from "@/app-pushapp/views/admin/push-notification/NotificationPreviewApp.vue";
import TemplatePresetSelector from "@/app-pushapp/views/admin/app-engagements/TemplatePresetSelector.vue";
import PageMarkerPreview from "@/app-pushapp/views/admin/app-engagements/PageMarkerPreview.vue";
import { PAGE_MARKER_TYPES } from "@/app-pushapp/views/admin/app-engagements/data/subTypes";
// import popupStyle from "@/app-pushapp/views/admin/push-notification/previews/stylesForPreviews/PopupStyle";
// import popoverStyle from "@/app-pushapp/views/admin/push-notification/previews/stylesForPreviews/PopoverStyle";
// import popupScript from "@/app-pushapp/views/admin/push-notification/previews/jsForPreviews/PopupFunction";
import { useAppEngagements } from "@/app-pushapp/views/admin/app-engagements/useAppEngagements";
import { useAppEngagementsStore } from "@/app-pushapp/views/admin/app-engagements/useAppEngagementsStore";
import { useProfileVariables } from "@app-pushapp/views/admin/push-notification/useProfileVariables";

const required = (v) => !!v || "This field is required";

const { show } = inject("snackbar");

const props = defineProps({
  edit: { type: String },
  templateId: String,
  readonly: {
    type: Boolean,
    default: false,
  },
  // embedded: { type: Boolean, default: false },
});

const { TYPES, SUB_TYPES } = useAppEngagements();
const AppEngagementsStore = useAppEngagementsStore();
const { profileSuggestions, fetchProfileFields, buildProfileVarMap } = useProfileVariables();

const route = useRoute();
const IS_PAGE = route.name?.includes("admin-app-engagements-templates-add");
// const PARAM_ID = route.params.id;
const PARAM_ID = IS_PAGE && !props.templateId ? route.params.id : null;
const QUERY_COPY = route.query.t_copy;
const TEMPLATE_ID = computed(() => { return props.templateId });
// const QUERY_EDIT = route.query.t_edit; // stop using

const router = useRouter();

const isLoading = ref(false);
const isPreStep = ref(true);
const activeTemplateTab = ref("tab-details");
const template = reactive({
  type: null,
  subType: null,
  desc: "",
  code: "",
  model: { data: [] },
  style: {
    code: "simple",
    title: "",
    message: "",
    category: null,

    image_url: "",
    logo_url: "",
    button1_url: "",
    button2_url: "",

    /** styled */
    line_1: "",
    line_2: "",
    line_3: "",
    line1_font_size: null,
    line2_font_size: null,
    line3_font_size: null,
    line1_font_color: "",
    line2_font_color: "",
    line3_font_color: "",
    bg_color: "",
    bg_color_gradient: "",
    bg_color_gradient_dir: null,
    button1_bg_color: "",
    button1_font_color: "",
    button2_bg_color: "",
    button2_font_color: "",
    progress_color: "",
    align: "left",

    /** roadblock */
    height: "",
    width: "",
    btn: [],
  },
});
const view = ref({
  platform: "ios",
  mode: "collapse",
  appearance: "light",
});
const templatePreview = computed(() => {
  return {
    view: view.value,
    ...template,
    // options: {
    //   buttons: template.buttonGroupFields.value,
    // },
  };
});
const availableSubTypes = computed(() =>
  SUB_TYPES.filter((sub) => sub.type === template.type)
);
const formFields = computed(() => {
  const matched = SUB_TYPES.find(
    (s) =>
      (template.subType &&
        s.value === template.subType &&
        s.type === template.type) ||
      (!template.subType && s.value === template.type)
  );
  return matched?.form?.fields ?? [];
});
const catalogPages = ref([]);
const previewMode = ref("template");
const pageMarkerType = computed(() => PAGE_MARKER_TYPES[template.type]);
const selectedPage = computed(() =>
  catalogPages.value.find((p) => p.code === template.style.page_id) || null
);
// Preview-only wallpaper for non-tooltip/inline templates (not part of saved HTML)
const previewPageBgUrl = computed(() => {
  if (pageMarkerType.value) return null;
  return selectedPage.value?.screenshot?.mediaUrl || null;
});

const fetchCatalogPages = async () => {
  try {
    const res = await AppEngagementsStore.fetchCatalogPages();
    catalogPages.value = res?.data?.data?.options || [];
  } catch (error) {
    console.log("fetchCatalogPages error", error);
  }
};

const onMarkerSelect = (markerId) => {
  template.style.placeholder_id = markerId;
};

watch(
  () => template.type,
  (type) => {
    if (type && !catalogPages.value.length) fetchCatalogPages();
  },
  { immediate: true }
);

watch(
  () => selectedPage.value?.code,
  (code) => {
    if (pageMarkerType.value) previewMode.value = code ? "page" : "template";
  }
);

const formRef = ref();
const formRefVersion = ref(1);
const isInitialLoad = ref(true);

function onFormUpdate(updated) {
  Object.assign(template, updated);
  // console.log('[Parent] got update:', template.style)
}
const submit = async () => {
  let validationResult = await formRef.value.validate();
  console.log("val res", validationResult);

  if (!validationResult.valid) {
    return;
  }

  if (PARAM_ID) await onUpdate();
  else await onCreate();
  console.log(
    "valid form",
    formRef.value,
    template,
    JSON.stringify(template, null, 2)
  );
};
const deleteFromPayload = (template) => {
  delete template.createdAt;
  delete template.updatedAt;
  delete template._id;
  delete template.__v;
};
const createPayload = () => {
  if (template.view) delete template.view;
  const payload = {
    ...template,
    style: { ...(template.style || {}) },
    profileVarMap: buildProfileVarMap(template.style),
  };
  const dismissTimer = payload.style.dismiss_timer;
  if (dismissTimer != null && dismissTimer !== "") {
    const seconds = Number(dismissTimer);
    if (!Number.isNaN(seconds)) payload.style.dismiss_timer = Math.round(seconds * 1000);
  }
  return payload;
};
const notificationPreviewRef = ref(null);
async function saveTemplateHtml() {
  await nextTick();
  const baseType = template.type
    .replace(/-/g, "")
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());
  const refName = `${baseType}PreviewRef`;
  let popStyle, popScript;

  try {
    const { default: style } = await import(
      `@/app-pushapp/views/admin/push-notification/previews/stylesForPreviews/${baseType}Style`
    );
    popStyle = style;
  } catch {
    popStyle = "";
  }

  try {
    const { popScript: script } = await import(
      `@/app-pushapp/views/admin/push-notification/previews/jsForPreviews/${baseType}Function`
    );
    popScript = script;
  } catch {
    popScript = "";
  }

  if (notificationPreviewRef.value?.[refName]?.$el) {
    const el = notificationPreviewRef.value[refName].$el;
    let html = el.outerHTML;
    html = html.replace(
      /<video/g,
      '<video muted="" webkit-playsinline="" preload="auto" playsinline=""'
    );

    template.style.html = `
      <!DOCTYPE html>
      <html lang="en"> 
        <head>
          <meta charset="UTF-8"> 
          <meta name="viewport" content="width=device-width, initial-scale=1.0"> 
          <title></title> 
          <style> ${popStyle}</style>
        </head>
        <body>
          ${html}
          ${popScript}
        </body>
      </html>`;
  }
}

const onUpdate = async () => {
  try {
    isLoading.value = true;
    await saveTemplateHtml();
    template.style.code = template.subType || template.type;
    let payload = createPayload();
    await AppEngagementsStore.updateTemplate(template._id, payload);
    show({ message: "Template updated successfully", color: "success" });
    router.push({ name: "admin-app-engagements-templates-list" });
  } catch (error) {
    console.error(error);
    show({
      message: error?.response?.data?.errorMsg
        ? error.response.data.errorMsg
        : error,
      color: "error",
    });
  } finally {
    isLoading.value = false;
  }
};
const _onUpdate = async () => {
  try {
    isLoading.value = true;
    await saveTemplateHtml();
    template.style.code = template.subType || template.type;
    let payload = createPayload();
    let res = await AppEngagementsStore.updateTemplate(template._id, payload);
    return res.data;
  } catch (error) {
    console.error(error);
    show({
      message: error?.response?.data?.errorMsg
        ? error.response.data.errorMsg
        : error,
      color: "error",
    });
  } finally {
    isLoading.value = false;
  }
};
const onCreate = async () => {
  try {
    isLoading.value = true;
    await saveTemplateHtml();
    template.style.code = template.subType || template.type;
    let payload = createPayload();
    deleteFromPayload(payload);
    await AppEngagementsStore.createTemplate(payload);
    show({ message: "Template created successfully", color: "success" });
    router.push({ name: "admin-app-engagements-templates-list" });
  } catch (error) {
    console.error(error);
    show({
      message: error?.response?.data?.errorMsg
        ? error.response.data.errorMsg
        : error,
      color: "error",
    });
  } finally {
    isLoading.value = false;
  }
};

const _onCreate = async () => {
  try {
    isLoading.value = true;
    await saveTemplateHtml();
    template.style.code = template.subType || template.type;
    let payload = createPayload();
    deleteFromPayload(payload);
    let res = await AppEngagementsStore.createTemplate(payload);
    return res.data;
  } catch (error) {
    console.error(error);
    throw error;
  } finally {
    isLoading.value = false;
  }
};
const saveTemplate = async () => {
  if (template._id) {
    return await _onUpdate();
  }
  return await _onCreate();
};

const isValid = async () => {
  let validationResult = await formRef.value?.validate();
  if (!validationResult?.valid) return false;
  return true;
};

const sanitizeAndUnderscore = (str) => {
  return str.replace(/[^\w\s]/g, "").replace(/\s+/g, "_");
};
const fetchDetails = async (val, isCopy = false) => {
  AppEngagementsStore.fetchTemplate({ id: val })
    .then(async (response) => {
      const _template = response.data.data;
      isInitialLoad.value = false;
      Object.assign(template, {
        ...template,
        ..._template,
      });
      const dismissTimer = template.style?.dismiss_timer;
      if (dismissTimer != null && dismissTimer !== "") {
        const ms = Number(dismissTimer);
        if (!Number.isNaN(ms)) template.style.dismiss_timer = ms / 1000;
      }
      await nextTick();
      if (isCopy) template.desc = "";
      // isPreStep.value = false;
    })
    .catch((error) => {
      console.log(error);
      show({
        message: error?.response?.data?.errorMsg
          ? error.response.data.errorMsg
          : error,
        color: "error",
      });
    });
};

onMounted(async () => {
  fetchProfileFields();
  if (PARAM_ID || QUERY_COPY || TEMPLATE_ID.value) isPreStep.value = false;
  if (TEMPLATE_ID.value) await fetchDetails(TEMPLATE_ID.value);
  else if (PARAM_ID) await fetchDetails(PARAM_ID);
  else {
    if (QUERY_COPY) await fetchDetails(QUERY_COPY, true);
    else isInitialLoad.value = false;
  }
  // setInterval(()=> console.log("id page", isPreStep.value), 10000);
});
function goToPreStep() {
  if(props.edit) router.push({ name: "admin-app-engagements-campaigns-add" });
  isPreStep.value = true;
}
function onPresetSelect({ type, subType }) {
  template.type = type;
  template.subType = subType;
  isPreStep.value = false;
}
async function handlePreviewTemplate(templateFromPreview) {
  Object.assign(template, structuredClone(templateFromPreview));
  isPreStep.value = false;
  await nextTick();
}

watch(
  () => template.type,
  (val) => {
    formRefVersion.value += 1;
    if (!!isInitialLoad.value) template.subType = null;
  }
);

watch(
  () => template.subType,
  (val) => {
    formRefVersion.value += 1;
    if (val) template.style.code = val;
    else template.style.code = null;
  }
);

watch(
  () => template.desc,
  (val) => {
    template.code = sanitizeAndUnderscore(val);
  }
);

watch(
  () => props.edit,
  async (val) => {
    console.log("props.edit updated", val, isPreStep.value);
    if(!!val) {
      isPreStep.value = false;
      // fetch full template and set state
      await fetchDetails(val);
    }
  },
  { immediate: true }
);

defineExpose({ isPreStep, isValid, _onCreate, _onUpdate, saveTemplate });
</script>

<template>
  <v-row v-if="isPreStep">
    <v-col cols="12" md="12">
      <TemplatePresetSelector
        @select="onPresetSelect"
        @selectTemplate="handlePreviewTemplate"
      />
    </v-col>
  </v-row>
  <div v-else style="display: flex">
    <v-row style="display: flex; flex: 1;min-height: 700px;">
      <v-col
        v-if="!isPreStep"
        cols="12"
        md="8"
        style="overflow-y: auto; max-height: 100%; padding-right: 16px"
      >
        <v-card>
          <v-row
            class="align-center justify-space-between"
            style="margin: 16px"
          >
            <v-col class="pa-0" cols="auto">
              <div>
                <div class="text-h6">
                  {{ PARAM_ID ? "Edit" : props.edit ? "" : "Create" }} Template
                </div>
                <div class="text-subtitle-2">
                  This template will be used for In-App Engagements
                </div>
              </div>
            </v-col>
            <v-col
              class="pa-0"
              cols="auto"
              v-if="!(PARAM_ID || QUERY_COPY || props.edit || TEMPLATE_ID)"
            >
              <v-btn variant="outlined" color="primary" @click="goToPreStep">
                ← Back to pre step
              </v-btn>
            </v-col>
          </v-row>
          <!-- <v-card-item class="pb-0">
            <v-card-title>Create Template</v-card-title>
            <v-card-subtitle
              >This template will be used for sending Push
              Notification</v-card-subtitle
            >
          </v-card-item> -->

          <VTabs v-model="activeTemplateTab">
            <VTab value="tab-details"> Details </VTab>
            <VTab value="tab-variables"> Variables </VTab>
          </VTabs>

          <VCard flat>
            <VCardText>
              <VWindow
                v-model="activeTemplateTab"
                class="disable-tab-transition"
              >
                <VWindowItem value="tab-details">
                  <div>
                    <VForm ref="formRef" :key="formRefVersion">
                      <VRow>
                        <VCol cols="12" md="6">
                          <AppSelect
                            v-model="template.type"
                            :items="TYPES"
                            label="Type"
                            disabled
                            item-title="label"
                            item-value="value"
                            :rules="[required]"
                          />
                        </VCol>
                        <VCol cols="12" md="6">
                          <AppSelect
                            v-if="
                              availableSubTypes.length > 1 ||
                              (availableSubTypes.length === 1 &&
                                availableSubTypes[0].value !== template.type)
                            "
                            v-model="template.subType"
                            disabled
                            item-title="label"
                            item-value="value"
                            :items="availableSubTypes"
                            :rules="
                              availableSubTypes.length > 1 ||
                              (availableSubTypes.length === 1 &&
                                availableSubTypes[0].value !== template.type)
                                ? [required] : []
                            "
                            label="Subtype"
                          />
                        </VCol>
                        <VCol cols="12" md="6">
                          <AppTextField
                            v-model="template.desc"
                            label="Template Name"
                            placeholder="Enter name"
                            :rules="[required]"
                            :disabled="!!(PARAM_ID || props.edit || TEMPLATE_ID)"
                            prepend-inner-icon="mdi-text-box"
                          />
                        </VCol>
                      </VRow>
                      <VDivider class="mt-4 mb-4" v-if="formFields.length" />
                      <DynamicForm
                        :formData="template"
                        :fields="formFields"
                        :readonly="props.readonly"
                        :extra-suggestions="profileSuggestions"
                        :pages="catalogPages"
                        @update:formData="onFormUpdate"
                      />
                    </VForm>
                  </div>
                </VWindowItem>

                <VWindowItem value="tab-variables">
                  <VRow>
                    <VCol cols="12" md="12">
                      <DynamicFieldEditor
                        v-model="template.model"
                        :fields="[
                          toRef(template.style, 'title'),
                          toRef(template.style, 'message'),
                          toRef(template.style, 'line_1'),
                          toRef(template.style, 'line_2'),
                          toRef(template.style, 'line_3'),
                          toRef(template.style, 'richline_1'),
                          toRef(template.style, 'image_url'),
                          toRef(template.style, 'bg_image_url'),
                          toRef(template.style, 'image_urls'),
                        ]"
                        :dynamic-prefixes="['data', 'profile', 'event']"
                      />
                    </VCol>
                  </VRow>
                </VWindowItem>
              </VWindow>
            </VCardText>
            <template v-if="IS_PAGE">
              <VDivider />
              <VCardText class="d-flex gap-4">
                <VBtn :disabled="isLoading || TEMPLATE_ID" @click="submit">{{
                  isLoading ? "loading..." : PARAM_ID ? "Update" : "Create"
                }}</VBtn>
                <VBtn
                  variant="outlined"
                  color="secondary"
                  :to="{ name: 'admin-app-engagements-templates-list' }"
                >
                  Cancel
                </VBtn>
              </VCardText>
            </template>
          </VCard>
        </v-card>
      </v-col>

      <!-- Preview Column -->
      <VCol v-if="!isPreStep" cols="12" md="4" style="margin-top: 13px;container-type: inline-size;">
        <div v-if="pageMarkerType && selectedPage" class="d-flex justify-center mb-3">
          <VBtnToggle v-model="previewMode" density="compact" variant="outlined" color="primary" divided mandatory>
            <VBtn value="page" size="small" prepend-icon="tabler-photo">Page</VBtn>
            <VBtn value="template" size="small" prepend-icon="tabler-template">Template</VBtn>
          </VBtnToggle>
        </div>
        <div class="preview-stack">
          <div v-if="pageMarkerType && selectedPage && previewMode === 'page'" class="d-flex justify-center">
            <PageMarkerPreview
              :page="selectedPage"
              :template="template"
              :marker-type="pageMarkerType"
              :selected-id="template.style.placeholder_id"
              :readonly="props.readonly"
              @select="onMarkerSelect"
            />
          </div>
          <VRow :class="['row-block', { 'preview-hidden': pageMarkerType && selectedPage && previewMode === 'page' }]">
            <v-col cols="12" class="d-flex justify-center pt-0">
              <NotificationPreviewApp
                :template="templatePreview"
                :page-bg-url="previewPageBgUrl"
                ref="notificationPreviewRef"
              />
            </v-col>
          </VRow>
        </div>
      </VCol>
    </v-row>
  </div>
</template>

<style>
.row-block {
  height: 100%;
  max-height: 550px;
}
.preview-stack {
  position: relative;
  height: 100%;
}
.preview-stack .preview-hidden {
  position: absolute;
  inset: 0 0 auto 0;
  visibility: hidden;
  pointer-events: none;
}
@container (max-width: 300px) {
  .row-block {
    height: auto;
    aspect-ratio: 9 / 15;
  }
}
@container (max-width: 259px) {
  .row-block {
    height: auto;
    aspect-ratio: 9 / 14;
  }
}
</style>
