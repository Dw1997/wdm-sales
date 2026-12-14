<template>
  <view v-if="visible" class="price-modal-mask" @tap.self="emit('close')">
    <view class="price-modal">
      <view class="price-title">{{ showCost && auth.isAdmin ? '修改单价 / 成本' : '修改单价' }}</view>
      <view v-if="title" class="price-subtitle">{{ title }}</view>
      <view v-if="showCost && auth.isAdmin" class="field-label">本单售价</view>
      <view class="price-input-row">
        <text class="price-prefix">¥</text>
        <input
          v-model="inputText"
          class="price-input"
          type="digit"
          :focus="visible"
          confirm-type="done"
          :placeholder="quotePrice.toFixed(2)"
          @confirm="onConfirm"
        />
        <text v-if="unit" class="price-unit">/{{ unit }}</text>
      </view>
      <view class="price-ref-row">
        <text class="price-ref">客户价 {{ formatMoney(quotePrice) }}</text>
        <text class="price-ref">最低售价 {{ formatMoney(minPrice) }}</text>
      </view>
      <view v-if="isBelowMin" class="price-warn">
        {{ warnText }}
      </view>
      <template v-if="showCost && auth.isAdmin">
        <view class="field-label cost-label-row">
          <text>本单成本价</text>
          <text v-if="quoteCostPrice !== null && quoteCostPrice !== undefined" class="price-ref">
            参考成本 {{ formatMoney(quoteCostPrice) }}
          </text>
        </view>
        <view class="price-input-row cost-input-row">
          <text class="price-prefix">¥</text>
          <input
            v-model="costInputText"
            class="price-input"
            type="digit"
            confirm-type="done"
            :placeholder="quoteCostPrice !== null && quoteCostPrice !== undefined ? quoteCostPrice.toFixed(2) : '0.00'"
            @confirm="onConfirm"
          />
          <text v-if="unit" class="price-unit">/{{ unit }}</text>
        </view>
        <view class="cost-hint">仅作本单快照并沿用至后续新单，不改商品基础成本</view>
      </template>
      <view class="price-actions">
        <view class="btn-outline" @tap="onReset">{{ showCost && auth.isAdmin ? '恢复默认' : '恢复原价' }}</view>
        <view class="btn-primary" @tap="onConfirm">确定</view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatMoney } from '@/utils/format'
import { useAuthStore } from '@/stores/auth'

const props = withDefaults(
  defineProps<{
    visible: boolean
    price: number
    quotePrice: number
    minPrice: number
    title?: string
    unit?: string
    showCost?: boolean
    costPrice?: number | null
    quoteCostPrice?: number | null
  }>(),
  {
    title: '',
    unit: '',
    showCost: false,
    costPrice: null,
    quoteCostPrice: null,
  },
)

const emit = defineEmits<{
  (e: 'confirm', price: number, costPrice?: number | null): void
  (e: 'reset'): void
  (e: 'close'): void
}>()

const auth = useAuthStore()
const inputText = ref('')
const costInputText = ref('')

watch(
  () => [props.visible, props.costPrice] as const,
  ([v]) => {
    if (v) {
      inputText.value = props.price > 0 ? props.price.toFixed(2) : ''
      if (props.showCost && auth.isAdmin) {
        const c = props.costPrice ?? props.quoteCostPrice
        costInputText.value = c !== null && c !== undefined ? String(c) : ''
      }
    }
  },
)

const isBelowMin = computed(() => {
  const val = Number(inputText.value)
  return Number.isFinite(val) && val > 0 && props.minPrice > 0 && val < props.minPrice
})

const warnText = computed(() =>
  auth.isAdmin
    ? '⚠️ 低于最低售价，管理员改价将直接生效（仅提示）'
    : '⚠️ 低于最低售价，提交订单后需管理员审批',
)

function onConfirm() {
  const val = Number(inputText.value)
  if (!Number.isFinite(val) || val <= 0) {
    uni.showToast({ title: '请输入有效单价', icon: 'none' })
    return
  }
  const rounded = Math.round(val * 100) / 100
  let costOut: number | undefined
  if (props.showCost && auth.isAdmin && costInputText.value.trim() !== '') {
    const costVal = Number(costInputText.value)
    if (!Number.isFinite(costVal) || costVal < 0) {
      uni.showToast({ title: '请输入有效成本价（≥ 0）', icon: 'none' })
      return
    }
    const roundedCost = Math.round(costVal * 10000) / 10000
    const initialCost = props.costPrice ?? props.quoteCostPrice
    if (initialCost === null || initialCost === undefined || roundedCost !== initialCost) {
      costOut = roundedCost
    }
  }
  emit('confirm', rounded, costOut)
  emit('close')
}

function onReset() {
  emit('reset')
  emit('close')
}
</script>

<style lang="scss" scoped>
.price-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 400;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
}

.price-modal {
  width: 600rpx;
  background: #ffffff;
  border-radius: 20rpx;
  padding: 32rpx;
  box-sizing: border-box;
}

.price-title {
  font-size: 32rpx;
  font-weight: 600;
  color: #1f2937;
  text-align: center;
}

.price-subtitle {
  margin-top: 8rpx;
  font-size: 26rpx;
  color: #6b7280;
  text-align: center;
}

.price-input-row {
  margin-top: 28rpx;
  display: flex;
  align-items: center;
  gap: 12rpx;
  height: 88rpx;
  padding: 0 20rpx;
  border-radius: 12rpx;
  background: #f3f5f8;
  border: 2rpx solid #e5e9f0;
  box-sizing: border-box;
}

.price-prefix {
  font-size: 30rpx;
  color: #6b7280;
}

.price-input {
  flex: 1;
  font-size: 32rpx;
  color: #1f2937;
  font-variant-numeric: tabular-nums;
}

.price-unit {
  font-size: 26rpx;
  color: #6b7280;
}

.price-ref-row {
  margin-top: 16rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 24rpx;
}

.price-ref {
  color: #9ca3af;
}

.field-label {
  margin-top: 24rpx;
  font-size: 24rpx;
  font-weight: 600;
  color: #4b5563;
}

.cost-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cost-input-row {
  margin-top: 12rpx;
}

.cost-hint {
  margin-top: 10rpx;
  font-size: 22rpx;
  color: #9ca3af;
  line-height: 1.4;
}

.price-warn {
  margin-top: 16rpx;
  padding: 16rpx 20rpx;
  border-radius: 12rpx;
  background: #fef2f2;
  border: 2rpx solid #fecaca;
  font-size: 24rpx;
  color: #dc2626;
  line-height: 1.5;
}

.price-actions {
  margin-top: 32rpx;
  display: flex;
  gap: 20rpx;
}

.price-actions .btn-outline,
.price-actions .btn-primary {
  flex: 1;
  height: 80rpx;
  border-radius: 12rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
}

.btn-outline {
  background: #ffffff;
  border: 2rpx solid $uni-color-primary;
  color: $uni-color-primary;
}
</style>
