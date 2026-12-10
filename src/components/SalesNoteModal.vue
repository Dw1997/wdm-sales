<template>
  <view class="sn-root">
    <!-- #ifdef APP-PLUS -->
    <view
      class="sn-canvas"
      :prop="renderPayload"
      :change:prop="salesCanvas.onPayloadChange"
    />
    <!-- #endif -->

    <view v-if="show" class="sn-mask" @tap="close">
      <view class="sn-panel" @tap.stop>
        <view class="sn-head">
          <text class="sn-head-title">销售单</text>
          <view class="sn-close" @tap="close">×</view>
        </view>

        <scroll-view scroll-y class="sn-body">
          <view v-if="rendering" class="sn-state">
            <view class="sn-spinner" />
            <text class="sn-state-text">正在生成销售单图片…</text>
          </view>
          <view v-else-if="previewUrl" class="sn-preview">
            <image
              class="sn-image"
              :src="previewUrl"
              mode="widthFix"
              show-menu-by-longpress
              @tap="previewImage"
            />
            <text class="sn-tip">{{ platformTip }}</text>
          </view>
          <view v-else class="sn-state">
            <text class="sn-state-text">{{ errorText || '暂无可预览的销售单' }}</text>
          </view>
        </scroll-view>

        <!-- #ifdef MP-WEIXIN -->
        <canvas id="salesNoteCanvas" canvas-id="salesNoteCanvas" type="2d" class="sn-canvas" />
        <!-- #endif -->

        <view class="sn-actions">
          <!-- #ifdef H5 -->
          <view class="sn-btn sn-btn-primary" :class="{ 'is-disabled': !imageBlob }" @tap="copyImage">复制图片</view>
          <view class="sn-btn sn-btn-ghost" :class="{ 'is-disabled': !previewUrl }" @tap="downloadImage">下载销售单</view>
          <view class="sn-btn sn-btn-ghost" :class="{ 'is-disabled': !order }" @tap="copyText">复制文字</view>
          <!-- #endif -->
          <!-- #ifdef APP-PLUS -->
          <view class="sn-btn sn-btn-ghost" :class="{ 'is-disabled': !previewUrl }" @tap="shareToWechat">转发到微信</view>
          <view class="sn-btn sn-btn-primary" :class="{ 'is-disabled': !previewUrl }" @tap="saveToAlbumApp">保存到相册</view>
          <view class="sn-btn sn-btn-ghost" :class="{ 'is-disabled': !order }" @tap="copyText">复制文字</view>
          <!-- #endif -->
          <!-- #ifdef MP-WEIXIN -->
          <view class="sn-btn sn-btn-primary" :class="{ 'is-disabled': !previewUrl }" @tap="shareToFriend">转发给好友</view>
          <view class="sn-btn sn-btn-ghost" :class="{ 'is-disabled': !previewUrl }" @tap="saveToAlbumMp">保存到相册</view>
          <view class="sn-btn sn-btn-ghost" :class="{ 'is-disabled': !order }" @tap="copyText">复制文字</view>
          <!-- #endif -->
        </view>
      </view>
    </view>
  </view>
</template>

<script lang="ts">
export default {
  methods: {
    onAppRenderDone(payload: string | { dataUrl?: string; error?: string }) {
      ;(this as any).$?.exposed?.onAppRenderDone?.(payload)
    },
  },
}
</script>

<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, ref, watch } from 'vue'
import type { Order } from '@/types'
import { computeSalesNoteLayout, formatSalesNoteText, renderSalesNoteToContext } from '@/utils/salesNoteRender'
import { getCachedShopInfo, loadSalesNoteTemplate } from '@/utils/salesNoteLoader'
import type { ImageElement, SalesNoteTemplate } from '@/utils/salesNoteTemplate'
// #ifdef H5
import { copyImageBlobH5, downloadDataUrlH5, renderSalesNoteH5 } from '@/utils/salesNoteRender'
// #endif

const props = defineProps<{
  show: boolean
  order: Order | null
}>()

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void
}>()

const instance = getCurrentInstance()

// renderjs 模块在视图层绑定，此声明仅供模板类型检查使用，不生成运行时代码。
declare const salesCanvas: { onPayloadChange: (...args: any[]) => void }

const rendering = ref(false)
const previewUrl = ref('')
const errorText = ref('')
const imageBlob = ref<Blob | null>(null)
const renderPayload = ref('')

const orderNo = computed(() => props.order?.order_no || '')

let platformTip = '长按图片可保存或转发'
// #ifdef H5
platformTip = '可直接点击复制图片粘贴到微信，或长按图片转发/保存'
// #endif
// #ifdef APP-PLUS
platformTip = '可保存到相册或直接转发到微信发送给客户'
// #endif
// #ifdef MP-WEIXIN
platformTip = '点击转发给好友，或长按图片发送给客户'
// #endif

let renderSeq = 0
let appResolve: ((ok: boolean) => void) | null = null
let savedAppPath = ''

function resetState() {
  rendering.value = true
  previewUrl.value = ''
  errorText.value = ''
  imageBlob.value = null
  savedAppPath = ''
}

function close() {
  renderSeq += 1
  if (appResolve) appResolve(false)
  emit('update:show', false)
}

async function render() {
  const order = props.order
  if (!order) return
  const seq = ++renderSeq
  resetState()
  try {
    const tpl = await loadSalesNoteTemplate()
    if (seq !== renderSeq) return

    // #ifdef H5
    const { dataUrl, blob } = await renderSalesNoteH5(order, tpl)
    if (seq !== renderSeq) return
    if (!dataUrl) throw new Error('empty canvas')
    previewUrl.value = dataUrl
    imageBlob.value = blob
    // #endif

    // #ifdef APP-PLUS
    const ok = await renderOnApp(order, tpl)
    if (seq !== renderSeq) return
    if (!ok) throw new Error('app render failed')
    // #endif

    // #ifdef MP-WEIXIN
    await renderOnMiniProgram(order, tpl)
    if (seq !== renderSeq) return
    // #endif
  } catch {
    if (seq === renderSeq) errorText.value = '销售单生成失败，请重试'
  } finally {
    if (seq === renderSeq) rendering.value = false
  }
}

watch(
  () => [props.show, props.order?.order_no] as const,
  ([visible]) => {
    if (visible && props.order) void render()
  },
  { immediate: true },
)

// ---------- 通用操作 ----------
function previewImage() {
  if (!previewUrl.value) return
  uni.previewImage({ urls: [previewUrl.value] })
}

function copyText() {
  const order = props.order
  if (!order) return
  uni.setClipboardData({
    data: formatSalesNoteText(order, getCachedShopInfo()),
    success: () => uni.showToast({ title: '已复制，可粘贴到微信发送', icon: 'none' }),
  })
}

// ---------- H5 ----------
// #ifdef H5
function copyImage() {
  void (async () => {
    const ok = await copyImageBlobH5(imageBlob.value)
    uni.showToast({
      title: ok ? '图片已复制，去微信粘贴发送' : '当前浏览器不支持复制图片，请长按图片保存',
      icon: 'none',
    })
  })()
}

function downloadImage() {
  if (!previewUrl.value) return
  downloadDataUrlH5(previewUrl.value, `销售单-${orderNo.value || 'order'}.png`)
  uni.showToast({ title: '已开始下载，也可长按图片保存', icon: 'none' })
}
// #endif

// ---------- App（renderjs 渲染 + HTML5+ 保存/转发） ----------
function renderOnApp(order: Order, tpl: SalesNoteTemplate): Promise<boolean> {
  return new Promise((resolve) => {
    appResolve = (ok: boolean) => {
      appResolve = null
      resolve(ok)
    }
    renderPayload.value = JSON.stringify({ order, template: tpl, ts: Date.now() })
    setTimeout(() => {
      if (appResolve) appResolve(false)
    }, 12000)
  })
}

/** 供 renderjs 模块通过 ownerInstance.callMethod 回调。 */
function onAppRenderDone(payload: string | { dataUrl?: string; error?: string }) {
  const dataUrl = typeof payload === 'string' ? payload : payload?.dataUrl || ''
  const err = typeof payload === 'string' ? '' : payload?.error || ''
  if (err) console.warn('[SalesNoteModal] app render error:', err)
  const ok = dataUrl.startsWith('data:image')
  if (ok) previewUrl.value = dataUrl
  appResolve?.(ok)
}

defineExpose({ onAppRenderDone })

function ensureAppImageFile(): Promise<string> {
  if (savedAppPath) return Promise.resolve(savedAppPath)
  const dataUrl = previewUrl.value
  const plus = (globalThis as any).plus
  if (!plus || !dataUrl) return Promise.resolve('')
  const base64 = dataUrl.replace(/^data:image\/[a-z+]+;base64,/, '')
  const name = `sales-note-${orderNo.value || Date.now()}`
  const relPath = `_doc/${name}.png`
  return new Promise((resolve) => {
    const bitmap = new plus.nativeObj.Bitmap(name)
    bitmap.loadBase64Data(
      base64,
      () => {
        bitmap.save(
          relPath,
          { overwrite: true },
          () => {
            bitmap.clear()
            savedAppPath = plus.io.convertLocalFileSystemURL(relPath)
            resolve(savedAppPath)
          },
          () => {
            bitmap.clear()
            resolve('')
          },
        )
      },
      () => resolve(''),
    )
  })
}

function saveToAlbumApp() {
  void (async () => {
    if (!previewUrl.value) return
    const filePath = await ensureAppImageFile()
    if (!filePath) {
      uni.showToast({ title: '图片未就绪，请稍后重试', icon: 'none' })
      return
    }
    uni.saveImageToPhotosAlbum({
      filePath,
      success: () => uni.showToast({ title: '已保存到相册', icon: 'success' }),
      fail: () => uni.showToast({ title: '请允许相册权限后重试', icon: 'none' }),
    })
  })()
}

function shareToWechat() {
  void (async () => {
    if (!previewUrl.value) return
    const filePath = await ensureAppImageFile()
    if (!filePath) {
      uni.showToast({ title: '图片未就绪，请稍后重试', icon: 'none' })
      return
    }
    const plus = (globalThis as any).plus
    if (!plus?.share?.sendWithSystem) {
      saveToAlbumApp()
      return
    }
    plus.share.sendWithSystem({ type: 'image', pictures: [filePath] }, () => {}, () => {
      uni.saveImageToPhotosAlbum({
        filePath,
        success: () => uni.showToast({ title: '已保存到相册，可在微信中发送', icon: 'none' }),
        fail: () => uni.showToast({ title: '转发已取消', icon: 'none' }),
      })
    })
  })()
}

// ---------- 微信小程序（canvas 2d） ----------
function getCanvasNode(): Promise<any> {
  return new Promise((resolve) => {
    const query = instance?.proxy
      ? uni.createSelectorQuery().in(instance.proxy)
      : uni.createSelectorQuery()
    query
      .select('#salesNoteCanvas')
      .fields({ node: true, size: true } as any, (res: any) => resolve(res?.node || null))
      .exec()
  })
}

function exportCanvasImage(canvas: any): Promise<string> {
  return new Promise((resolve, reject) => {
    uni.canvasToTempFilePath(
      {
        canvas,
        fileType: 'png',
        success: (res: any) => resolve(res.tempFilePath),
        fail: () => reject(new Error('导出图片失败')),
      } as any,
      instance?.proxy as any,
    )
  })
}

async function renderOnMiniProgram(order: Order, tpl: SalesNoteTemplate) {
  const layout = computeSalesNoteLayout(order, tpl)
  await nextTick()
  const node = await getCanvasNode()
  if (!node) throw new Error('canvas node missing')
  node.width = layout.width * layout.scale
  node.height = layout.height * layout.scale
  const ctx = node.getContext('2d')
  if (!ctx) throw new Error('canvas ctx missing')

  const loaded = new Map<string, any>()
  const srcs = tpl.elements
    .filter((e): e is ImageElement => e.type === 'image' && e.visible && Boolean(e.src))
    .map((e) => e.src)
  await Promise.all(
    srcs.map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = node.createImage()
          img.onload = () => {
            loaded.set(src, img)
            resolve()
          }
          img.onerror = () => resolve()
          img.src = src
        }),
    ),
  )

  renderSalesNoteToContext(ctx, order, tpl, loaded)
  previewUrl.value = await exportCanvasImage(node)
}

function saveToAlbumMp() {
  if (!previewUrl.value) return
  uni.saveImageToPhotosAlbum({
    filePath: previewUrl.value,
    success: () => uni.showToast({ title: '已保存到相册', icon: 'success' }),
    fail: () => uni.showToast({ title: '请允许相册权限后重试', icon: 'none' }),
  })
}

function shareToFriend() {
  if (!previewUrl.value) return
  const wx = (globalThis as any).wx
  if (wx && typeof wx.showShareImageMenu === 'function') {
    wx.showShareImageMenu({
      path: previewUrl.value,
      fail: () => previewImage(),
    })
    return
  }
  previewImage()
}
</script>

<!-- #ifdef APP-PLUS -->
<script module="salesCanvas" lang="renderjs">
import * as salesNoteRender from '../utils/salesNoteRender'

export default {
  methods: {
    // @ts-ignore
    async onPayloadChange(payload, _oldValue, ownerInstance) {
      if (!payload) return
      let parsed = null
      try {
        parsed = JSON.parse(payload)
      } catch (e) {
        return
      }
      const order = parsed && parsed.order
      const template = parsed && parsed.template
      if (!order || !template) return

      try {
        const { dataUrl } = await salesNoteRender.renderSalesNoteH5(order, template)
        ownerInstance.callMethod('onAppRenderDone', {
          dataUrl: dataUrl || '',
          error: dataUrl ? '' : 'empty dataUrl',
        })
      } catch (e) {
        ownerInstance.callMethod('onAppRenderDone', {
          dataUrl: '',
          error: e && e.message ? e.message : String(e),
        })
      }
    },
  },
}
</script>
<!-- #endif -->

<style lang="scss" scoped>
.sn-mask {
  position: fixed;
  inset: 0;
  z-index: 500;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: flex-end;
}

.sn-panel {
  width: 100%;
  max-height: 90vh;
  background: $uni-bg-color;
  border-radius: $uni-border-radius-lg $uni-border-radius-lg 0 0;
  padding: 24rpx 24rpx calc(24rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}

.sn-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 16rpx;
  border-bottom: 2rpx solid $uni-border-color;
}

.sn-head-title {
  font-size: 32rpx;
  font-weight: 600;
  color: $uni-text-color;
}

.sn-close {
  width: 56rpx;
  height: 56rpx;
  line-height: 52rpx;
  text-align: center;
  font-size: 40rpx;
  color: $uni-text-color-grey;
}

.sn-body {
  flex: none;
  height: 62vh;
  margin: 20rpx 0;
}

.sn-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.sn-image {
  width: 100%;
  border-radius: $uni-border-radius-base;
  background: #ffffff;
  box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.08);
}

.sn-tip {
  margin-top: 16rpx;
  font-size: 22rpx;
  color: $uni-text-color-placeholder;
  text-align: center;
  line-height: 1.5;
}

.sn-state {
  min-height: 360rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20rpx;
}

.sn-state-text {
  font-size: 26rpx;
  color: $uni-text-color-grey;
}

.sn-spinner {
  width: 56rpx;
  height: 56rpx;
  border: 4rpx solid $uni-border-color;
  border-top-color: $uni-color-primary;
  border-radius: $uni-border-radius-circle;
  animation: sn-spin 0.8s linear infinite;
}

@keyframes sn-spin {
  to {
    transform: rotate(360deg);
  }
}

.sn-canvas {
  position: fixed;
  left: -9999rpx;
  top: 0;
  width: 600rpx;
  height: 800rpx;
}

.sn-actions {
  display: flex;
  gap: 16rpx;
  padding-top: 16rpx;
  border-top: 2rpx solid $uni-border-color;
}

.sn-btn {
  flex: 1;
  height: 80rpx;
  border-radius: $uni-border-radius-base;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26rpx;
}

.sn-btn-primary {
  background: $uni-color-primary;
  color: $uni-text-color-inverse;
}

.sn-btn-ghost {
  background: $uni-bg-color;
  border: 2rpx solid $uni-border-color;
  color: $uni-text-color;
}

.sn-btn.is-disabled {
  opacity: 0.5;
}
</style>
