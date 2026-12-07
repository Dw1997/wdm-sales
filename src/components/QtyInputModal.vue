<template>
  <view v-if="visible" class="qty-modal-mask" @tap.self="emit('close')">
    <view class="qty-modal">
      <view class="qty-title">修改数量</view>
      <view v-if="title" class="qty-subtitle">{{ title }}</view>
      <view class="qty-input-row">
        <input
          v-model="inputText"
          class="qty-input"
          :type="allowDecimal ? 'digit' : 'number'"
          :focus="visible"
          confirm-type="done"
          placeholder="请输入数量"
          @confirm="onConfirm"
        />
        <text v-if="unit" class="qty-unit">{{ unit }}</text>
      </view>
      <view class="qty-hint">{{ hintText() }}</view>
      <view class="qty-actions">
        <view class="btn-outline" @tap="emit('close')">取消</view>
        <view class="btn-primary" @tap="onConfirm">确定</view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { formatQty } from '@/utils/format'
import { parseInputQty } from '@/utils/qty'

const props = withDefaults(
  defineProps<{
    visible: boolean
    value: number
    title?: string
    unit?: string
    allowDecimal?: boolean
    min?: number
  }>(),
  {
    title: '',
    unit: '',
    allowDecimal: false,
    min: 0,
  },
)

const emit = defineEmits<{
  (e: 'confirm', value: number): void
  (e: 'close'): void
}>()

const inputText = ref('')

watch(
  () => props.visible,
  (v) => {
    if (v) inputText.value = props.value > 0 ? formatQty(props.value) : ''
  },
)

function hintText(): string {
  const base = props.allowDecimal ? '支持输入 1 位小数' : '请输入整数'
  return props.min <= 0 ? `${base}，输 0 可移除` : base
}

function onConfirm() {
  const res = parseInputQty(inputText.value, {
    allowDecimal: props.allowDecimal,
    min: props.min,
  })
  if (!res.ok) {
    uni.showToast({ title: res.message, icon: 'none' })
    return
  }
  emit('confirm', res.value)
  emit('close')
}
</script>

<style lang="scss" scoped>
.qty-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 400;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
}

.qty-modal {
  width: 600rpx;
  background: #ffffff;
  border-radius: 20rpx;
  padding: 32rpx;
  box-sizing: border-box;
}

.qty-title {
  font-size: 32rpx;
  font-weight: 600;
  color: #1f2937;
  text-align: center;
}

.qty-subtitle {
  margin-top: 8rpx;
  font-size: 26rpx;
  color: #6b7280;
  text-align: center;
}

.qty-input-row {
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

.qty-input {
  flex: 1;
  font-size: 32rpx;
  color: #1f2937;
  font-variant-numeric: tabular-nums;
}

.qty-unit {
  font-size: 26rpx;
  color: #6b7280;
}

.qty-hint {
  margin-top: 12rpx;
  font-size: 24rpx;
  color: #9ca3af;
}

.qty-actions {
  margin-top: 32rpx;
  display: flex;
  gap: 20rpx;
}

.qty-actions .btn-outline,
.qty-actions .btn-primary {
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
