<template>
  <view class="empty-state" :style="{ padding: padding }">
    <view class="empty-icon-wrap">
      <image :src="iconSrc" class="empty-icon-img" mode="aspectFit" />
    </view>
    <view class="empty-text">{{ text }}</view>
    <view v-if="action" class="empty-action" @tap="$emit('action')">{{ action }}</view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { resolveIconName, svgIcon } from '@/utils/icons'

const props = withDefaults(defineProps<{
  icon?: string
  text?: string
  action?: string
  padding?: string
}>(), {
  icon: 'inbox',
  text: '暂无数据',
  action: '',
  padding: '120rpx 32rpx',
})

const iconSrc = computed(() => svgIcon(resolveIconName(props.icon, 'inbox'), '#94a3b8', 1.8))

defineEmits<{ action: [] }>()
</script>

<style lang="scss" scoped>
.empty-state {
  text-align: center;
  color: #94a3b8;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.empty-icon-wrap {
  width: 112rpx;
  height: 112rpx;
  border-radius: 50%;
  background: #f1f5f9;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 20rpx;
}
.empty-icon-img {
  width: 56rpx;
  height: 56rpx;
}
.empty-text {
  font-size: 26rpx;
  color: #94a3b8;
}
.empty-action {
  margin-top: 24rpx;
  display: inline-block;
  padding: 12rpx 40rpx;
  background: $uni-color-primary;
  color: #fff;
  border-radius: 40rpx;
  font-size: 26rpx;
}
</style>
