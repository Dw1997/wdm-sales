// src/utils/notificationPoller.ts - App 端后台轮询未读消息并弹 Android 原生通知栏。
import { messageApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { NOTIFICATION_TYPE } from '@/utils/dict'
import { navigateToMessage, resolveMessageUrl } from '@/utils/messageNav'
import type { Message } from '@/types'

export const POLL_INTERVAL_MS = 20000

const LAST_NOTIFIED_KEY_PREFIX = 'wdm_last_notified_msg_id_'
const PERMISSION_REQUESTED_KEY = 'wdm_notification_permission_requested'
const CHANNEL_ID = 'wdm_sales_alerts'
const CHANNEL_NAME = '业务订单与审批提醒'

let pollTimer: ReturnType<typeof setInterval> | null = null
let isPolling = false

interface AndroidIntent {
  setFlags(flags: number): void
  putExtra(key: string, value: unknown): void
}

interface AndroidNotificationChannel {
  enableVibration(enable: boolean): void
}

/** Android 13+ 申请通知权限；用本地标记确保只静默申请一次。 */
export function requestNotificationPermissionApp() {
  // #ifdef APP-PLUS
  try {
    if (plus.os.name !== 'Android') return
    if (uni.getStorageSync(PERMISSION_REQUESTED_KEY)) return
    const Build = plus.android.importClass('android.os.Build') as unknown as {
      VERSION: { SDK_INT: number }
    }
    if (Build.VERSION.SDK_INT < 33) return
    uni.setStorageSync(PERMISSION_REQUESTED_KEY, 1)
    plus.android.requestPermissions(
      ['android.permission.POST_NOTIFICATIONS'],
      () => {},
      () => {},
    )
  } catch {
    /* 权限申请失败不影响业务主流程 */
  }
  // #endif
}

/** 通过 plus.android 直接调用 Android NotificationManager 弹出系统通知栏。 */
export function showAndroidLocalNotification(
  id: number,
  title: string,
  content: string,
  targetUrl: string,
) {
  // #ifdef APP-PLUS
  try {
    if (plus.os.name !== 'Android') return
    const invoke = plus.android.invoke as unknown as (
      obj: unknown,
      name: string,
      ...args: unknown[]
    ) => unknown
    const newObject = plus.android.newObject as unknown as (
      ...args: unknown[]
    ) => PlusAndroidInstanceObject
    const main = plus.android.runtimeMainActivity()
    const Build = plus.android.importClass('android.os.Build') as unknown as {
      VERSION: { SDK_INT: number }
    }
    const sdkInt = Build.VERSION.SDK_INT
    const NotificationManager = plus.android.importClass('android.app.NotificationManager') as unknown as {
      IMPORTANCE_HIGH: number
    }
    const Notification = plus.android.importClass('android.app.Notification') as unknown as {
      DEFAULT_ALL: number
    }
    const Intent = plus.android.importClass('android.content.Intent') as unknown as {
      new (context: unknown, cls: unknown): AndroidIntent
      FLAG_ACTIVITY_SINGLE_TOP: number
      FLAG_ACTIVITY_CLEAR_TOP: number
    }
    const PendingIntent = plus.android.importClass('android.app.PendingIntent') as unknown as {
      getActivity(context: unknown, requestCode: number, intent: unknown, flags: number): unknown
    }

    const manager = invoke(main, 'getSystemService', 'notification')

    if (sdkInt >= 26) {
      const NotificationChannel = plus.android.importClass('android.app.NotificationChannel') as unknown as {
        new (channelId: string, name: string, importance: number): AndroidNotificationChannel
      }
      const channel = new NotificationChannel(
        CHANNEL_ID,
        CHANNEL_NAME,
        NotificationManager.IMPORTANCE_HIGH,
      )
      channel.enableVibration(true)
      invoke(manager, 'createNotificationChannel', channel)
    }

    const intent = new Intent(main, invoke(main, 'getClass'))
    invoke(intent, 'setFlags', Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP)
    invoke(intent, 'putExtra', 'wdm_msg_id', id)
    invoke(intent, 'putExtra', 'wdm_target_url', targetUrl)

    const pendingFlags = sdkInt >= 31 ? 0x08000000 | 0x04000000 : 0x08000000
    const pendingIntent = PendingIntent.getActivity(main, id, intent, pendingFlags)

    const appInfo = invoke(main, 'getApplicationInfo')
    const icon = plus.android.getAttribute(appInfo as PlusAndroidInstanceObject, 'icon') as number
    const builder =
      sdkInt >= 26
        ? newObject('android.app.Notification$Builder', main, CHANNEL_ID)
        : newObject('android.app.Notification$Builder', main)
    invoke(builder, 'setSmallIcon', icon)
    invoke(builder, 'setContentTitle', title)
    invoke(builder, 'setContentText', content)
    invoke(builder, 'setAutoCancel', true)
    invoke(builder, 'setDefaults', Notification.DEFAULT_ALL)
    invoke(builder, 'setContentIntent', pendingIntent)
    const notification = invoke(builder, 'build')
    invoke(manager, 'notify', id, notification)
  } catch {
    /* 通知失败不影响业务主流程 */
  }
  // #endif
}

/** App onShow 时消费通知点击 Intent，标记已读并跳转目标页面。 */
export function consumePendingNotificationIntent() {
  // #ifdef APP-PLUS
  try {
    if (plus.os.name !== 'Android') return
    const invoke = plus.android.invoke as unknown as (
      obj: unknown,
      name: string,
      ...args: unknown[]
    ) => unknown
    const main = plus.android.runtimeMainActivity()
    const intent = invoke(main, 'getIntent')
    if (!intent) return
    const rawMsgId = invoke(intent, 'getIntExtra', 'wdm_msg_id', 0)
    const rawTargetUrl = invoke(intent, 'getStringExtra', 'wdm_target_url')
    invoke(intent, 'removeExtra', 'wdm_msg_id')
    invoke(intent, 'removeExtra', 'wdm_target_url')
    const msgId = Number(rawMsgId)
    if (!Number.isFinite(msgId) || msgId <= 0) return
    const targetUrl =
      typeof rawTargetUrl === 'string' && rawTargetUrl ? rawTargetUrl : '/pages/messages/index'
    messageApi.markRead(msgId).catch(() => {})
    navigateToMessage({ link: targetUrl })
  } catch {
    /* 非 Android 或 Intent 异常时静默跳过 */
  }
  // #endif
}

function readLastNotifiedId(userId: number): number | null {
  try {
    const raw = uni.getStorageSync(`${LAST_NOTIFIED_KEY_PREFIX}${userId}`)
    if (raw === '' || raw === null || raw === undefined) return null
    const value = Number(raw)
    return Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

function writeLastNotifiedId(userId: number, id: number) {
  try {
    uni.setStorageSync(`${LAST_NOTIFIED_KEY_PREFIX}${userId}`, id)
  } catch {
    /* ignore */
  }
}

function notifyMessage(msg: Message) {
  const typeLabel = NOTIFICATION_TYPE[msg.type]?.label
  showAndroidLocalNotification(
    msg.id,
    msg.title || typeLabel || '新消息',
    msg.content || typeLabel || '您有一条新消息',
    resolveMessageUrl(msg),
  )
}

/** 拉取一条未读消息并弹通知；首次运行只建立基线，不轰炸历史未读。 */
export async function pollMessagesNow() {
  if (isPolling) return
  const auth = useAuthStore()
  if (!auth.isLoggedIn) return
  const userId = auth.user?.id
  if (!userId) return
  isPolling = true
  try {
    const list = await messageApi.list({ unread_only: true, page_size: 20 })
    const messages = Array.isArray(list) ? list : []
    const lastNotifiedId = readLastNotifiedId(userId)
    if (lastNotifiedId === null) {
      const baseline = messages.reduce((max, msg) => Math.max(max, msg.id), 0)
      writeLastNotifiedId(userId, baseline)
      return
    }
    const fresh = messages
      .filter((msg) => msg.id > lastNotifiedId)
      .sort((a, b) => a.id - b.id)
    if (!fresh.length) return
    if (fresh.length <= 3) {
      fresh.forEach(notifyMessage)
    } else {
      fresh.slice(0, 2).forEach(notifyMessage)
      const restCount = fresh.length - 2
      showAndroidLocalNotification(
        fresh[fresh.length - 1].id,
        '新消息提醒',
        `还有 ${restCount} 条新通知，点击查看`,
        '/pages/messages/index',
      )
    }
    writeLastNotifiedId(userId, fresh[fresh.length - 1].id)
  } catch {
    /* 网络异常静默跳过，等下一个周期重试 */
  } finally {
    isPolling = false
  }
}

export function startNotificationPoller() {
  if (pollTimer !== null) return
  pollTimer = setInterval(() => {
    void pollMessagesNow()
  }, POLL_INTERVAL_MS)
}

export function stopNotificationPoller() {
  if (pollTimer === null) return
  clearInterval(pollTimer)
  pollTimer = null
}
