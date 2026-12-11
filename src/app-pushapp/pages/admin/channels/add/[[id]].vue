<script setup>
import ChannelEditable from "@app-pushapp/views/admin/channels/ChannelEditable.vue";
import { useChannelsStore } from "@app-pushapp/views/admin/channels/useChannelsStore";
import { usePushNotificationStore } from "@app-pushapp/views/admin/push-notification/usePushNotificationStore";
const { show } = inject("snackbar");

const route = useRoute();
const PARAM_ID = route.params.id;

const router = useRouter();

const channelsStore = useChannelsStore();
const pushNotificationStore = usePushNotificationStore();

const isLoading = ref(false);
const channelData = ref({
  platforms: [{ active: true }],
});
const formRef = ref();

onMounted(async () => {
  if (PARAM_ID) {
    channelsStore
      .fetchChannel({ id: PARAM_ID })
      .then((response) => {
        const ch = response.data?.data || response.data?.channel || response.data || {};
        channelData.value = {
          ...ch,
          channel_name: ch.name || ch.channel_name,
          lane: ch.lane || PARAM_ID,
          platforms: ch.pa?.platforms || ch.platforms || [{ active: true }],
        };
      })
      .catch((error) => {
        console.log(error);
        show({ message: "Failed to fetch Channel", color: "error" });
      });
  }
});

const uploadFileToDms = async (file) => {
  const formData = new FormData();
  formData.append("docs", file);
  const res = await pushNotificationStore.uploadDoc(formData);
  const url = res?.data?.remoteDetails?.Location;
  if (!url) throw new Error("DMS upload did not return a file URL");
  return url;
};

const buildChannelPayload = async ({ isUpdate }) => {
  let fileError = "";
  const platforms = [];

  for (const p of channelData.value.platforms || []) {
    const type = p.platform_type;
    const isWeb = type === "web";
    const platform = {
      platform_type: type,
      bundle_id: p.bundle_id,
      active: p.active !== false,
      fcm_file_path: null,
      file_path: null,
    };

    if (p.platform_id) platform.platform_id = p.platform_id;

    if (type === "ios") {
      platform.key_id = p.key_id;
      platform.team_id = p.team_id;
    }

    if (!isWeb) {
      if (p.file) {
        platform.file_path = await uploadFileToDms(p.file);
      } else if (p.file_path) {
        platform.file_path = p.file_path;
      } else if (!isUpdate || !p.platform_id) {
        fileError = `${fileError ? fileError + ", " : ""}${type}`;
      }
    }

    if (type === "ios") {
      if (p.fcm_file) {
        platform.fcm_file_path = await uploadFileToDms(p.fcm_file);
      } else if (p.fcm_file_path) {
        platform.fcm_file_path = p.fcm_file_path;
      }
    }

    platforms.push(platform);
  }

  const payload = {
    channel_name: channelData.value.channel_name,
    platforms,
  };

  return { payload, fileError };
};

const onCreate = async () => {
  let validationResult = await formRef.value.validate();

  console.log("onCreate", validationResult.errors);

  if (!validationResult.valid) {
    return;
  }

  try {
    isLoading.value = true;
    const { payload, fileError } = await buildChannelPayload({ isUpdate: false });

    if (fileError)
      return show({
        message: `${fileError} platform file missing`,
        color: "error",
      });

    await channelsStore.createChannel(payload);
    show({ message: "Channel created successfully", color: "success" });
    router.push({ name: "admin-channels-list" });
  } catch (error) {
    console.error(error);
    show({
      message: error?.message?.includes("DMS") ? error.message : "Failed to create Channel",
      color: "error",
    });
  } finally {
    isLoading.value = false;
  }
};

const onUpdate = async () => {
  let validationResult = await formRef.value.validate();

  console.log("onUpdate", validationResult.errors);

  if (!validationResult.valid) {
    return;
  }

  try {
    isLoading.value = true;
    const { payload, fileError } = await buildChannelPayload({ isUpdate: true });

    if (fileError)
      return show({
        message: `${fileError} platform file missing`,
        color: "error",
      });

    await channelsStore.updateChannel(
      channelData.value.lane || PARAM_ID,
      payload
    );
    show({ message: "Channel updated successfully", color: "success" });
    router.push({ name: "admin-channels-list" });
  } catch (error) {
    console.error(error);
    show({
      message: error?.message?.includes("DMS") ? error.message : "Failed to update Channel",
      color: "error",
    });
  } finally {
    isLoading.value = false;
  }
};

const onUpdatePlatform = async ({ channel_id, platform_id }) => {
  try {
    isLoading.value = true;

    await channelsStore.updatePlatform(
      { channel_id, platform_id },
      { user_id: "user123" }
    );

    show({ message: "Platform updated successfully", color: "success" });
    router.push({ name: "admin-channels-list" });
  } catch (error) {
    console.error(error);
    show({ message: "Failed to update Platform", color: "error" });
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <VRow>
    <VCol cols="12" md="9">
      <VForm ref="formRef">
        <VRow>
          <VCol cols="12">
            <ChannelEditable
              :data="channelData"
              @update-platform="onUpdatePlatform"
            />
          </VCol>
        </VRow>
        <VRow>
          <VCol cols="12" class="text-right">
            <div class="px-6">
              <VBtn
                @click="PARAM_ID ? onUpdate() : onCreate()"
                class="mr-3"
                :disabled="isLoading"
                >{{
                  isLoading ? "loading..." : PARAM_ID ? "Update" : "Create"
                }}</VBtn
              >
              <VBtn
                variant="tonal"
                color="secondary"
                :to="{ name: 'admin-channels-list' }"
              >
                Cancel
              </VBtn>
            </div>
          </VCol>
        </VRow>
      </VForm>
    </VCol>
  </VRow>
</template>
