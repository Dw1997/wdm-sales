<template>
  <view v-if="visible" class="cart-mask" @tap="emit('close')">
    <view class="cart-sheet" @tap.stop>
      <view class="cs-hd">
        <view class="cs-title-wrap">
          <text class="cs-title">已选商品</text>
          <text class="cs-count">共 {{ formatQty(cart.totalCount) }} 件</text>
        </view>
        <view class="cs-hd-right">
          <text v-if="!cart.isEmpty && cart.customerId" class="cs-hold" @tap="onHold">挂起</text>
          <text v-if="!cart.isEmpty" class="cs-clear" @tap="onClear">清空</text>
          <view class="cs-close" @tap="emit('close')">×</view>
        </view>
      </view>

      <scroll-view scroll-y class="cs-body">
        <view v-if="cart.items.length" class="cs-list">
          <view v-for="(item, idx) in cart.items" :key="`${item.sku.id}-${idx}`" class="cs-item">
            <view class="cs-info">
              <text class="cs-name">{{ item.spuName }}</text>
              <text class="cs-spec">{{ item.spec }}</text>
              <view class="cs-calc-row">
                <text v-if="item.manual" class="cs-manual">[手改] </text>
                <text class="cs-price" :class="{ warn: cart.isBelowMin(item) }">
                  {{ formatMoney(item.price) }}/{{ item.unit }} × {{ formatQty(item.quantity) }} =
                </text>
                <text class="cs-amount">{{ formatMoney(item.amount) }}</text>
              </view>
              <view class="cs-low-line">
                <text v-if="cart.isBelowMin(item)" class="cs-low-tag">低于最低价</text>
                <text class="cs-min-price">最低 {{ formatMoney(item.minPrice) }}</text>
                <text v-if="auth.isAdmin && item.costPrice !== undefined" class="cs-min-price">
                  {{ item.manualCost ? '[手改成本] ' : '' }}成本 {{ formatMoney(item.costPrice) }}
                </text>
              </view>
            </view>

            <view class="cs-right">
              <view v-if="canOverride" class="cs-right-top">
                <view class="cs-edit-price" @tap.stop="openPriceModal(item)">
                  {{ auth.isAdmin ? '改价/成本' : '改价' }}
                </view>
              </view>
              <qty-stepper
                :model-value="item.quantity"
                :allow-decimal="item.sku.allow_decimal"
                @change="(next) => onSetQty(item, next)"
                @edit="openQtyModal(item)"
              />
            </view>
          </view>
        </view>
        <view v-else class="cs-empty">
          <text>购物车空空如也</text>
        </view>
      </scroll-view>

      <view class="cs-foot">
        <view class="cs-total">
          <view class="cs-total-top">
            <text class="cs-total-label">合计</text>
            <text v-if="cart.hasBelowMin" class="cs-low-tag">含低价审批</text>
          </view>
          <text class="cs-total-val">{{ formatMoney(cart.totalAmount) }}</text>
        </view>
        <button class="btn-primary cs-submit" :disabled="cart.isEmpty" @tap="goConfirm">
          去结算 ({{ formatQty(cart.totalCount) }})
        </button>
      </view>
    </view>
  </view>
  <qty-input-modal
    :visible="qtyModal.visible"
    :value="qtyModal.value"
    :title="qtyModal.title"
    :unit="qtyModal.unit"
    :allow-decimal="qtyModal.allowDecimal"
    :min="0"
    @confirm="onConfirmQtyModal"
    @close="qtyModal.visible = false"
  />
  <price-input-modal
    :visible="priceModal.visible"
    :price="priceModal.price"
    :quote-price="priceModal.quotePrice"
    :min-price="priceModal.minPrice"
    :show-cost="auth.isAdmin"
    :cost-price="priceModal.costPrice"
    :quote-cost-price="priceModal.quoteCostPrice"
    :title="priceModal.title"
    :unit="priceModal.unit"
    @confirm="onConfirmPriceModal"
    @reset="onResetPriceModal"
    @close="priceModal.visible = false"
  />
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useCartStore, type CartItem } from '@/stores/cart'
import { useAuthStore } from '@/stores/auth'
import { formatMoney, formatQty } from '@/utils/format'
import QtyStepper from '@/components/QtyStepper.vue'
import QtyInputModal from '@/components/QtyInputModal.vue'
import PriceInputModal from '@/components/PriceInputModal.vue'

defineProps<{ visible: boolean }>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'held'): void
}>()

const cart = useCartStore()
const auth = useAuthStore()
const canOverride = computed(() => auth.can('order.price_override') || auth.isAdmin)

const editingItem = ref<CartItem | null>(null)
const qtyModal = reactive({
  visible: false,
  value: 1,
  title: '',
  unit: '',
  allowDecimal: false,
})
const priceEditingItem = ref<CartItem | null>(null)
const priceModal = reactive({
  visible: false,
  price: 0,
  quotePrice: 0,
  minPrice: 0,
  costPrice: null as number | null,
  quoteCostPrice: null as number | null,
  title: '',
  unit: '',
})

function onSetQty(item: CartItem, nextQty: number) {
  if (nextQty <= 0) {
    cart.removeItem(item)
    if (cart.isEmpty) emit('close')
  } else {
    cart.updateQuantity(item, nextQty)
  }
}

function openQtyModal(item: CartItem) {
  editingItem.value = item
  qtyModal.value = item.quantity
  qtyModal.title = `${item.spuName} · ${item.spec}`
  qtyModal.unit = item.unit
  qtyModal.allowDecimal = item.sku.allow_decimal
  qtyModal.visible = true
}

function onConfirmQtyModal(val: number) {
  if (editingItem.value) onSetQty(editingItem.value, val)
}

async function openPriceModal(item: CartItem) {
  priceEditingItem.value = item
  if (auth.isAdmin && item.quoteCostPrice === undefined) {
    await cart.ensureCostPrices()
  }
  priceModal.title = `${item.spuName} · ${item.spec}`
  priceModal.unit = item.unit
  priceModal.price = item.price
  priceModal.quotePrice = item.quotePrice
  priceModal.minPrice = item.minPrice
  priceModal.costPrice = item.costPrice ?? null
  priceModal.quoteCostPrice = item.quoteCostPrice ?? null
  priceModal.visible = true
}

function onConfirmPriceModal(val: number, costPrice?: number | null) {
  const item = priceEditingItem.value
  if (!item) return
  const priceChanged = val !== item.price
  if (priceChanged) {
    cart.updatePrice(item, val)
  }
  if (auth.isAdmin && costPrice !== undefined && costPrice !== null) {
    cart.updateCostPrice(item, costPrice)
  }
  if (priceChanged && item.minPrice > 0 && val < item.minPrice) {
    uni.showToast({
      title: auth.isAdmin ? '提示：已低于最低售价' : '低于最低售价，提交后需管理员审批',
      icon: 'none',
    })
  }
}

function onResetPriceModal() {
  if (priceEditingItem.value) {
    cart.resetPrice(priceEditingItem.value)
    if (auth.isAdmin) cart.resetCostPrice(priceEditingItem.value)
  }
}

function onHold() {
  if (cart.isEmpty || !cart.customerId) return
  const held = cart.holdCurrentOrder()
  if (held) {
    emit('close')
    emit('held')
    uni.showToast({ title: '已挂起，可随时恢复', icon: 'none' })
  }
}

function onClear() {
  uni.showModal({
    title: '清空购物车',
    content: '确认清空当前已选商品吗？',
    success: (res) => {
      if (res.confirm) {
        cart.clearItems()
        emit('close')
      }
    },
  })
}

function goConfirm() {
  if (cart.isEmpty) return
  emit('close')
  uni.navigateTo({ url: '/pages/order/confirm' })
}
</script>

<style lang="scss" scoped>
.cart-mask {
  position: fixed;
  inset: 0;
  z-index: 350;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.cart-sheet {
  background: #fff;
  border-radius: 28rpx 28rpx 0 0;
  max-height: 76vh;
  display: flex;
  flex-direction: column;
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
.cs-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx 18rpx;
  border-bottom: 2rpx solid #eef2f7;
}
.cs-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 12rpx;
}
.cs-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #1f2937;
}
.cs-count {
  font-size: 22rpx;
  color: #8894a5;
}
.cs-hd-right {
  display: flex;
  align-items: center;
  gap: 20rpx;
}
.cs-hold {
  font-size: 24rpx;
  color: $uni-color-primary;
  font-weight: 600;
}
.cs-clear {
  font-size: 24rpx;
  color: #6b7280;
}
.cs-close {
  width: 48rpx;
  height: 48rpx;
  border-radius: 50%;
  background: #f3f4f6;
  color: #6b7280;
  font-size: 34rpx;
  line-height: 48rpx;
  text-align: center;
}
.cs-body {
  max-height: 52vh;
  padding: 0 28rpx;
  box-sizing: border-box;
}
.cs-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  padding: 20rpx 0;
  border-bottom: 2rpx solid #f3f4f6;
}
.cs-item:last-child {
  border-bottom: 0;
}
.cs-info {
  flex: 1;
  min-width: 0;
}
.cs-name {
  display: block;
  font-size: 27rpx;
  font-weight: 600;
  color: #1f2937;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cs-spec {
  display: block;
  margin-top: 4rpx;
  font-size: 21rpx;
  color: #8894a5;
}
.cs-calc-row {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6rpx;
  margin-top: 6rpx;
}
.cs-manual {
  font-size: 22rpx;
  color: #6b7280;
}
.cs-price {
  font-size: 28rpx;
  font-weight: 600;
  color: #1f2937;
  font-variant-numeric: tabular-nums;
}
.cs-price.warn {
  color: #dc2626;
}
.cs-amount {
  font-size: 28rpx;
  font-weight: 700;
  color: #dc2626;
  font-variant-numeric: tabular-nums;
}
.cs-low-line {
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin-top: 6rpx;
}
.cs-low-tag {
  font-size: 18rpx;
  color: #dc2626;
  background: #fee2e2;
  padding: 2rpx 8rpx;
  border-radius: 6rpx;
  font-weight: 600;
}
.cs-edit-price {
  flex: none;
  padding: 8rpx 20rpx;
  border-radius: 24rpx;
  font-size: 24rpx;
  font-weight: 600;
  line-height: 1.2;
  color: $uni-color-primary;
  background: rgba(37, 99, 235, 0.1);
  border: 2rpx solid rgba(37, 99, 235, 0.25);
}
.cs-min-price {
  font-size: 20rpx;
  color: #9ca3af;
  font-variant-numeric: tabular-nums;
}
.cs-right {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12rpx;
}
.cs-right-top {
  display: flex;
  align-items: center;
  gap: 14rpx;
}
.cs-empty {
  padding: 80rpx 0;
  text-align: center;
  font-size: 26rpx;
  color: #9ca3af;
}
.cs-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18rpx 28rpx;
  border-top: 2rpx solid #eef2f7;
  background: #fff;
}
.cs-total {
  flex: 1;
  min-width: 0;
}
.cs-total-top {
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.cs-total-label {
  font-size: 22rpx;
  color: #9ca3af;
}
.cs-total-val {
  display: block;
  font-size: 34rpx;
  font-weight: 700;
  color: #dc2626;
  font-variant-numeric: tabular-nums;
}
.cs-submit {
  width: 260rpx;
  height: 78rpx;
  line-height: 78rpx;
  font-size: 28rpx;
}
.cs-submit[disabled] {
  opacity: 0.45;
}
</style>
