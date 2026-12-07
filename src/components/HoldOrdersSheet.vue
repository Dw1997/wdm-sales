<template>
  <view v-if="visible" class="hold-mask" @tap="emit('close')">
    <view class="hold-sheet" @tap.stop>
      <view class="hs-hd">
        <view class="hs-title-wrap">
          <text class="hs-title">挂起单</text>
          <text class="hs-count">共 {{ cart.heldCount }} 单</text>
        </view>
        <view class="hs-close" @tap="emit('close')">×</view>
      </view>

      <scroll-view scroll-y class="hs-body">
        <view v-if="cart.heldOrders.length" class="hs-list">
          <view v-for="order in cart.heldOrders" :key="order.id" class="hs-card">
            <view class="hs-card-top">
              <text class="hs-cust">{{ order.customerName }}</text>
              <text class="hs-time">{{ formatHeldTime(order.heldAt) }}</text>
            </view>
            <text class="hs-summary">{{ orderSummary(order) }}</text>
            <view class="hs-card-foot">
              <view class="hs-meta">
                <text class="hs-qty">{{ order.items.length }} 种 · {{ formatQty(order.totalCount) }} 件</text>
                <text class="hs-amount">{{ formatMoney(order.estimatedAmount) }}</text>
              </view>
              <view class="hs-ops">
                <text class="hs-del" @tap="onDelete(order)">删除</text>
                <view class="hs-restore" @tap="onRestore(order)">恢复</view>
              </view>
            </view>
          </view>
        </view>
        <view v-else class="hs-empty">
          <text class="hs-empty-txt">暂无挂起订单</text>
          <text class="hs-empty-sub">录单中途可点底部「挂起」，稍后随时恢复继续记</text>
        </view>
      </scroll-view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { useCartStore, type HeldOrder } from '@/stores/cart'
import { formatMoney, formatQty } from '@/utils/format'

defineProps<{ visible: boolean }>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'restored'): void
}>()

const cart = useCartStore()

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

function formatHeldTime(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  if (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  ) {
    return `今天 ${time}`
  }
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${time}`
}

function orderSummary(order: HeldOrder): string {
  const names = order.items.slice(0, 3).map((it) => `${it.spuName}×${formatQty(it.quantity)}`)
  return order.items.length > 3 ? `${names.join('、')} 等` : names.join('、')
}

async function doRestore(order: HeldOrder) {
  uni.showLoading({ title: '恢复并刷新报价...' })
  try {
    const ok = await cart.restoreHeldOrder(order.id)
    if (ok) {
      emit('close')
      emit('restored')
      uni.showToast({ title: `已恢复「${order.customerName}」`, icon: 'none' })
    }
  } finally {
    uni.hideLoading()
  }
}

function onRestore(order: HeldOrder) {
  if (!cart.isEmpty && cart.customerId) {
    uni.showModal({
      title: '当前购物车有未提交商品',
      content: `是否先自动挂起当前「${cart.customerName}」的订单，再恢复「${order.customerName}」？`,
      confirmText: '挂起并恢复',
      cancelText: '取消',
      success: (res) => {
        if (res.confirm) {
          cart.holdCurrentOrder()
          void doRestore(order)
        }
      },
    })
    return
  }
  void doRestore(order)
}

function onDelete(order: HeldOrder) {
  uni.showModal({
    title: '删除挂起单',
    content: `确认删除「${order.customerName}」的挂起单吗？`,
    success: (res) => {
      if (res.confirm) {
        cart.removeHeldOrder(order.id)
      }
    },
  })
}
</script>

<style lang="scss" scoped>
.hold-mask {
  position: fixed;
  inset: 0;
  z-index: 360;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.hold-sheet {
  background: #fff;
  border-radius: 28rpx 28rpx 0 0;
  max-height: 76vh;
  display: flex;
  flex-direction: column;
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
.hs-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx 18rpx;
  border-bottom: 2rpx solid #eef2f7;
}
.hs-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 12rpx;
}
.hs-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #1f2937;
}
.hs-count {
  font-size: 22rpx;
  color: #8894a5;
}
.hs-close {
  width: 48rpx;
  height: 48rpx;
  border-radius: 50%;
  background: #f3f4f6;
  color: #6b7280;
  font-size: 34rpx;
  line-height: 48rpx;
  text-align: center;
}
.hs-body {
  max-height: 56vh;
  padding: 16rpx 24rpx 24rpx;
  box-sizing: border-box;
}
.hs-list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.hs-card {
  background: #f8fafc;
  border: 2rpx solid #e8eef6;
  border-radius: 16rpx;
  padding: 20rpx;
}
.hs-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.hs-cust {
  font-size: 28rpx;
  font-weight: 700;
  color: #1f2937;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hs-time {
  flex: none;
  font-size: 21rpx;
  color: #9ca3af;
}
.hs-summary {
  display: block;
  margin-top: 8rpx;
  font-size: 23rpx;
  color: #6b7280;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hs-card-foot {
  margin-top: 14rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.hs-meta {
  display: flex;
  align-items: baseline;
  gap: 14rpx;
}
.hs-qty {
  font-size: 22rpx;
  color: #8894a5;
}
.hs-amount {
  font-size: 28rpx;
  font-weight: 700;
  color: #dc2626;
  font-variant-numeric: tabular-nums;
}
.hs-ops {
  display: flex;
  align-items: center;
  gap: 16rpx;
  flex: none;
}
.hs-del {
  font-size: 24rpx;
  color: #9ca3af;
  padding: 6rpx 10rpx;
}
.hs-restore {
  font-size: 24rpx;
  font-weight: 600;
  color: #fff;
  background: $uni-color-primary;
  padding: 10rpx 26rpx;
  border-radius: 28rpx;
}
.hs-empty {
  padding: 80rpx 24rpx;
  text-align: center;
}
.hs-empty-txt {
  display: block;
  font-size: 28rpx;
  color: #6b7280;
  font-weight: 500;
}
.hs-empty-sub {
  display: block;
  margin-top: 10rpx;
  font-size: 23rpx;
  color: #9ca3af;
}
</style>
