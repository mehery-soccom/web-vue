import { defineStore } from "pinia";
import DataService from "@/@common/services/DataService";

const normalizeChannel = (channel) => ({
  ...channel,
  channel_name: channel.channel_name || channel.name || "",
  channel_id: channel.channel_id || channel.lane || channel._id,
});

export const useChannelsStore = defineStore("ChannelsStore", {
  state: () => ({
    channels: [],
  }),
  getters: {
    channelsCount: (state) => state.channels.length,
  },
  actions: {
    // 👉 Fetch all Channels
    async fetchChannels() {
      let apiRes = await DataService.axios.get("/api/v1/channel");
      const channels = (apiRes.data.channels || apiRes.data?.results || []).map(
        normalizeChannel,
      );
      this.channels = channels;
      let res = {
        results: channels,
        data: {
          total: apiRes.data.total_channels || channels.length,
          page: 1,
        },
      };
      return res;
    },

    // 👉 Fetch single Channel
    fetchChannel({ id }) {
      return DataService.axios.get(`/api/v1/channel/${id}`);
    },

    // 👉 Create Channel
    createChannel(params) {
      return DataService.axios.post("/api/v1/channel", params);
    },

    // 👉 Update Channel
    updateChannel(id, params) {
      return DataService.axios.put(`/api/v1/channel/${id}`, params);
    },

    // 👉 Update Platform
    updatePlatform({ channel_id, platform_id }, params) {
      return DataService.axios.put(
        `/api/v1/channel/${channel_id}/platform/${platform_id}/deactivate`,
        params
      );
    },

    // 👉 Delete Channel
    deleteChannel({ id }) {
      return DataService.axios.delete(`/api/v1/channel/${id}?user_id=user123`, {
        toast: false,
      });
    },

    getAppInfo(id, params) {
      return DataService.axios.get(`/api/v1/channel/${id}`, params );
    },

    updateAppInfo(id, params) {
      return DataService.axios.get(`/api/v1/channel/${id}/credentials`, params );
    },
  },
});
