<script setup lang="ts">
import { watch } from "vue";
import { onLaunch, onShow, onHide } from "@dcloudio/uni-app";
import { useAuthStore } from "@/stores/auth";
import {
  consumePendingNotificationIntent,
  pollMessagesNow,
  requestNotificationPermissionApp,
  startNotificationPoller,
  stopNotificationPoller,
} from "@/utils/notificationPoller";

const auth = useAuthStore();

function startAppNotificationFlow() {
  requestNotificationPermissionApp();
  startNotificationPoller();
  void pollMessagesNow();
  consumePendingNotificationIntent();
}

onLaunch(() => {
  console.log("App Launch");
  auth.restore().then(() => {
    if (auth.isLoggedIn) startAppNotificationFlow();
  });
});
onShow(() => {
  console.log("App Show");
  if (auth.isLoggedIn) {
    startAppNotificationFlow();
  } else {
    stopNotificationPoller();
  }
});
onHide(() => {
  console.log("App Hide");
});

watch(
  () => auth.isLoggedIn,
  (loggedIn) => {
    if (loggedIn) {
      requestNotificationPermissionApp();
      startNotificationPoller();
    } else {
      stopNotificationPoller();
    }
  },
);
</script>

<style lang="scss">
@import "@/styles/global.scss";

/* Each uni-app page is wrapped in <page-meta>. We don't use it here. */
</style>
