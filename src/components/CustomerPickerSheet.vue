<template>
  <view v-if="visible" class="picker-mask" @tap="emit('close')">
    <view class="picker-sheet" @tap.stop>
      <view class="ps-hd">
        <text class="ps-title">{{ title }}</text>
        <view class="ps-close" @tap="emit('close')">×</view>
      </view>
      <view class="ps-search">
        <input
          v-model="keyword"
          class="ps-input"
          placeholder="搜门店名 / 手机号"
          confirm-type="search"
          @input="onSearchInput"
          @confirm="search"
        />
        <text v-if="keyword" class="ps-clear" @tap="clearSearch">×</text>
      </view>
      <scroll-view scroll-y class="ps-body">
        <view v-if="loading" class="ps-empty">搜索中...</view>
        <view v-else-if="list.length" class="ps-list">
          <view
            v-for="c in list"
            :key="c.id"
            class="ps-item"
            :class="{ active: selectedId === c.id }"
            @tap="pick(c)"
          >
            <view class="ps-item-info">
              <text class="ps-name">{{ c.name }}</text>
              <text class="ps-sub">
                {{ formatPhone(c.phone) }}
                <template v-if="regionText(c)"> · {{ regionText(c) }}</template>
              </text>
            </view>
            <text v-if="selectedId === c.id" class="ps-check">✓</text>
          </view>
        </view>
        <view v-else class="ps-empty">未找到匹配客户</view>
      </scroll-view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { customerApi } from '@/api'
import { formatPhone } from '@/utils/format'
import type { Customer } from '@/types'

const props = withDefaults(
  defineProps<{
    visible: boolean
    selectedId?: number | null
    title?: string
  }>(),
  {
    selectedId: null,
    title: '选择客户',
  },
)

const emit = defineEmits<{
  (e: 'select', customer: Customer): void
  (e: 'close'): void
}>()

const keyword = ref('')
const list = ref<Customer[]>([])
const loading = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | null = null
let requestSeq = 0

function regionText(c: Customer): string {
  return c.town || c.district || c.city || ''
}

async function search() {
  const seq = ++requestSeq
  loading.value = true
  try {
    const rows = await customerApi.list({
      keyword: keyword.value.trim() || undefined,
      page: 1,
      page_size: 30,
    })
    if (seq !== requestSeq) return
    list.value = rows
  } catch {
    if (seq !== requestSeq) return
    list.value = []
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

function onSearchInput() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void search()
  }, 250)
}

function clearSearch() {
  keyword.value = ''
  void search()
}

function pick(c: Customer) {
  emit('select', c)
  emit('close')
}

watch(
  () => props.visible,
  (v) => {
    if (v && !list.value.length) void search()
  },
)

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
})
</script>

<style lang="scss" scoped>
.picker-mask {
  position: fixed;
  inset: 0;
  z-index: 400;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.picker-sheet {
  background: #fff;
  border-radius: 28rpx 28rpx 0 0;
  max-height: 78vh;
  display: flex;
  flex-direction: column;
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
.ps-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 28rpx 16rpx;
}
.ps-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #1f2937;
}
.ps-close {
  width: 48rpx;
  height: 48rpx;
  border-radius: 50%;
  background: #f3f4f6;
  color: #6b7280;
  font-size: 34rpx;
  line-height: 48rpx;
  text-align: center;
}
.ps-search {
  position: relative;
  padding: 0 24rpx 16rpx;
  border-bottom: 2rpx solid #eef2f7;
}
.ps-input {
  width: 100%;
  height: 72rpx;
  padding: 0 60rpx 0 24rpx;
  background: #f3f5f8;
  border-radius: 36rpx;
  font-size: 26rpx;
  box-sizing: border-box;
}
.ps-clear {
  position: absolute;
  right: 42rpx;
  top: 14rpx;
  font-size: 34rpx;
  color: #9ca3af;
}
.ps-body {
  max-height: 54vh;
  padding: 8rpx 24rpx 20rpx;
  box-sizing: border-box;
}
.ps-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 20rpx 12rpx;
  border-bottom: 2rpx solid #f3f4f6;
}
.ps-item:last-child {
  border-bottom: 0;
}
.ps-item.active .ps-name {
  color: $uni-color-primary;
}
.ps-item-info {
  flex: 1;
  min-width: 0;
}
.ps-name {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
  color: #1f2937;
}
.ps-sub {
  display: block;
  margin-top: 4rpx;
  font-size: 22rpx;
  color: #8894a5;
}
.ps-check {
  font-size: 30rpx;
  font-weight: 700;
  color: $uni-color-primary;
}
.ps-empty {
  padding: 64rpx 0;
  text-align: center;
  font-size: 25rpx;
  color: #9ca3af;
}
</style>
