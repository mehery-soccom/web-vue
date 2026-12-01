<script setup>
import { ref } from "vue";
import RoadblockPreview from "./previews/RoadblockPreview.vue";
import BannerPreview from "./previews/BannerPreview.vue";
import PipPreview from "./previews/PipPreview.vue";
import BottomSheetPreview from "./previews/BottomSheetPreview.vue";
import TooltipPreview from "./previews/TooltipPreview.vue";
import FloaterPreview from "./previews/FloaterPreview.vue";
import InlinePreview from "./previews/InlinePreview.vue";

const props = defineProps({
  template: {
    type: Object,
    default: {},
  },
  // Preview-only page screenshot; not part of saved template HTML
  pageBgUrl: {
    type: String,
    default: null,
  },
});

// Encode spaces etc. so CSS/img src loads (e.g. "...832 deals.png")
const safePageBgUrl = computed(() => {
  if (!props.pageBgUrl) return null;
  try {
    return encodeURI(decodeURI(props.pageBgUrl));
  } catch {
    return encodeURI(props.pageBgUrl);
  }
});

const showNotification = ref(false);
const intervalId = ref(null);

onMounted(() => {
  loadNotification();
});

onUnmounted(() => {
  clearInterval(intervalId.value);
});

const loadNotification = () => {
  showNotification.value = false;
  setTimeout(() => (showNotification.value = true), 100);
};

const RoadblockPreviewRef = ref(null);
const BannerPreviewRef = ref(null);
const PipPreviewRef = ref(null);
const BottomsheetPreviewRef = ref(null);
const TooltipPreviewRef = ref(null);
const FloaterPreviewRef = ref(null);
const InlinePreviewRef = ref(null);
defineExpose({ RoadblockPreviewRef, BannerPreviewRef, PipPreviewRef, BottomsheetPreviewRef, TooltipPreviewRef, FloaterPreviewRef, InlinePreviewRef });
</script>

<template>
  <div :class="['phone-frame-app', template.view.platform, { 'has-page-bg': !!safePageBgUrl }]">
    <!-- Background -->
    <div :class="[template.view.platform + '-wallpaper']"></div>
    <img
      v-if="safePageBgUrl"
      class="page-bg-img"
      :src="safePageBgUrl"
      alt=""
    />
    <div class="ios-white-background" :class="{ 'page-bg-hidden': !!safePageBgUrl }"></div>

    <!-- Notch and Top Bar -->
    <div v-if="template.view.platform === 'ios'" class="notch-app"></div>

    <RoadblockPreview
      v-if="template.type === 'roadblock'"
      :template="template"
      ref="RoadblockPreviewRef"
    />
    <BannerPreview
      v-if="template.type === 'banner'"
      :template="template"
      ref="BannerPreviewRef"
    />
    <PipPreview
      v-if="template.type === 'pip'"
      :template="template"
      ref="PipPreviewRef"
    />
    <BottomSheetPreview
      v-if="template.type === 'bottom-sheet'"
      :template="template"
      ref="BottomsheetPreviewRef"
    />
    <TooltipPreview
      v-if="template.type === 'tooltip'"
      :template="template"
      ref="TooltipPreviewRef"
    />
    <FloaterPreview
      v-if="template.type === 'floater'"
      :template="template"
      ref="FloaterPreviewRef"
    />
    <InlinePreview
      v-if="template.type === 'inline'"
      :template="template"
      ref="InlinePreviewRef"
    />
  </div>
</template>

<style lang="scss">
.phone-frame-app {
  width: 360px;
  // height: 618px;
  border: 10px solid #bbb;
  border-radius: clamp(12px, 12%, 40px);
  overflow: hidden;
  position: relative;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
  background-color: #000;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.ios-wallpaper,
.android-wallpaper {
  position: absolute;
  inset: 0;
  background-color: #000;
  z-index: 0;
}
.page-bg-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center top;
  z-index: 0;
  pointer-events: none;
}
.phone-frame-app.has-page-bg {
  /* Match catalog screenshot ratio (393×852) so cover fills the whole phone */
  aspect-ratio: 393 / 852;
  height: auto;
}
.phone-frame-app.has-page-bg .pop-up-dimensions {
  position: absolute !important;
  inset: 0 !important;
  top: 0 !important;
  left: 0 !important;
  transform: none !important;
  width: 100% !important;
  height: 100% !important;
  aspect-ratio: unset !important;
  background-color: transparent !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  z-index: 2;
}
.ios-white-background {
  position: absolute;
  inset: 0;
  background-color: white;
  z-index: 1;
}
.ios-white-background.page-bg-hidden {
  display: none;
}

.notch-app {
  width: clamp(130px, 60%, 200px);
  height: 24px;
  background-color: #bbb;
  border-radius: 0 0 18px 18px;
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
}

.android-notch-app {
  width: 20px;
  height: 20px;
  background-color: black;
  border-radius: 10px;
  position: absolute;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2;
}

.carrier {
  width: 55px;
  text-align: center;
}

.ios-status-bar,
.android-status-bar {
  margin-top: 10px;
  z-index: 3;
  color: white;
  width: 100%;
  padding: 0 16px;
  font-size: 13px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  .left-icons,
  .right-icons {
    display: flex;
    gap: 15px;
    margin: 0 10px;
  }
}

.status-icons {
  display: flex;
  gap: 8px;
}

.ios-clock-block,
.android-clock-block {
  z-index: 2;
  text-align: center;
  margin-top: 32px;
  color: white;
}

.clock {
  font-size: 56px;
  font-weight: 600;
}

.date {
  font-size: 16px;
  margin-bottom: 4px;
}

.notification-preview {
  z-index: 2;
  border-radius: 18px;
  width: 92%;
  //background-color: rgba(30, 30, 30, 0.94);
  color: white;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);

  .notification-header {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .notification-image {
    width: 44px;
    height: 44px;
    border-radius: 12px;
  }

  .notification-previ {
    height: 30px;
    // min-width: 30px;
  }

  .notification-previ-image {
    width: 30px;
    height: 30px;
    border-radius: 12px;
  }

  .notification-text {
    flex: 1;
  }

  .notification-title-time {
    display: flex;
    justify-content: space-between;
    align-items: center;
    // margin-bottom: 4px;
  }
  .notification-message-previ {
    display: flex;
    justify-content: space-between;
    align-items: center;
    // margin-bottom: 4px;
  }

  .notification-text .title {
    font-weight: 600;
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 205px;
  }

  .notification-text .message {
    font-size: 13.5px;
    color: #ddd;
    line-height: 1.3;
    display: -webkit-box;
    line-clamp: 3;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .notification-time {
    font-size: 12px;
    color: #aaa;
    white-space: nowrap;
    width: 30px;
    height: 22.5px;
    text-align: center;
  }

  .expanded-content {
    margin-top: 12px;
  }

  .expanded-actions {
    display: flex;
    gap: 12px;
    justify-content: space-between;
  }

  .cta-button {
    width: 100%;
    padding: 6px 12px;
    background-color: rgba(255, 255, 255, 0.1);
    color: white;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    cursor: pointer;
  }

  .long-preview {
    img {
      width: 100%;
      height: 150px;
    }
  }
}

.bottom-icons {
  position: absolute;
  bottom: 18px;
  width: 100%;
  display: flex;
  justify-content: space-between;
  padding: 0 28px;
  font-size: 20px;
  color: white;
  opacity: 0.85;
  z-index: 1;
}

.fade-slide-enter-active {
  animation: fadeSlide 0.4s ease-out;
}

@keyframes fadeSlide {
  from {
    opacity: 0;
    transform: translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}


</style>
