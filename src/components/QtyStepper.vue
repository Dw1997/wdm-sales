<template>
  <view class="qty-stepper">
    <template v-if="modelValue > 0 || min > 0">
      <view
        class="step-btn minus"
        :class="{ disabled: disabled || (min > 0 && modelValue <= min) }"
        @tap.stop="onMinus"
      >−</view>
      <view class="step-num" @tap.stop="onEdit">{{ formatQty(modelValue) }}</view>
    </template>
    <view class="step-btn plus" :class="{ disabled }" @tap.stop="onPlus">+</view>
  </view>
</template>

<script setup lang="ts">
import { formatQty } from '@/utils/format'
import { stepDownQty, stepUpQty } from '@/utils/qty'

const props = withDefaults(
  defineProps<{
    modelValue: number
    min?: number
    allowDecimal?: boolean
    disabled?: boolean
    beforeChange?: () => boolean
  }>(),
  {
    min: 0,
    allowDecimal: false,
    disabled: false,
    beforeChange: undefined,
  },
)

const emit = defineEmits<{
  (e: 'change', nextQty: number): void
  (e: 'edit'): void
}>()

function guard(): boolean {
  if (props.disabled) return false
  if (props.beforeChange && !props.beforeChange()) return false
  return true
}

function onPlus() {
  if (!guard()) return
  emit('change', stepUpQty(props.modelValue))
}

function onMinus() {
  if (!guard()) return
  if (props.min > 0 && props.modelValue <= props.min) return
  emit('change', stepDownQty(props.modelValue, props.min))
}

function onEdit() {
  if (!guard()) return
  emit('edit')
}
</script>

<style lang="scss" scoped>
.qty-stepper {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8rpx;
  flex: none;
}
.step-btn {
  width: 46rpx;
  height: 46rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: 600;
  line-height: 1;
}
.step-btn.minus {
  border: 2rpx solid $uni-color-primary;
  color: $uni-color-primary;
  background: #fff;
  box-sizing: border-box;
}
.step-btn.plus {
  background: $uni-color-primary;
  color: #fff;
}
.step-btn.disabled {
  opacity: 0.4;
}
.step-num {
  min-width: 44rpx;
  padding: 0 6rpx;
  text-align: center;
  font-size: 26rpx;
  font-weight: 600;
  color: #1f2937;
  font-variant-numeric: tabular-nums;
}
</style>
