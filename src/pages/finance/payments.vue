<template>
  <view class="page">
    <view class="filter-head">
      <view class="search-box">
        <input
          v-model="keyword"
          class="search-input"
          placeholder="搜索客户名 / 订单号 / 微信单号"
          confirm-type="search"
          @confirm="reload"
        />
        <text v-if="keyword" class="clear-btn" @tap="clearKeyword">✕</text>
      </view>
      <view class="tabs">
        <view
          v-for="tab in channelTabs"
          :key="tab.value"
          class="tab"
          :class="{ active: channel === tab.value }"
          @tap="selectChannel(tab.value)"
        >
          {{ tab.label }}
        </view>
      </view>

      <view class="filter-bar">
        <view
          class="filter-chip"
          :class="{ active: customerChipActive }"
          @tap="showCustomerPicker = true"
        >
          <text class="chip-txt">{{ customerChipText }}</text>
          <text v-if="customerChipActive" class="chip-clear" @tap.stop="clearCustomer">✕</text>
          <text v-else class="chip-arrow">▾</text>
        </view>

        <view
          class="filter-chip"
          :class="{ active: datePreset !== 'all' }"
          @tap="toggleDatePanel"
        >
          <text class="chip-txt">{{ dateChipText }}</text>
          <text v-if="datePreset !== 'all'" class="chip-clear" @tap.stop="clearDate">✕</text>
          <text v-else class="chip-arrow">{{ datePanelOpen ? '▴' : '▾' }}</text>
        </view>
      </view>

      <view v-if="datePanelOpen" class="date-panel">
        <view class="preset-row">
          <view
            v-for="p in datePresets"
            :key="p.value"
            class="preset-chip"
            :class="{ active: datePreset === p.value }"
            @tap="selectPreset(p.value)"
          >
            {{ p.label }}
          </view>
        </view>

        <view v-if="datePreset === 'custom'" class="custom-row">
          <picker
            class="date-picker"
            mode="date"
            :value="dateFrom"
            :end="dateTo || todayStr"
            @change="onFromChange"
          >
            <view class="date-pick" :class="{ placeholder: !dateFrom }">
              {{ dateFrom || '开始日期' }}
            </view>
          </picker>
          <text class="date-sep">至</text>
          <picker
            class="date-picker"
            mode="date"
            :value="dateTo"
            :start="dateFrom || '2020-01-01'"
            :end="todayStr"
            @change="onToChange"
          >
            <view class="date-pick" :class="{ placeholder: !dateTo }">
              {{ dateTo || '结束日期' }}
            </view>
          </picker>
        </view>
      </view>
    </view>

    <scroll-view scroll-y class="list-scroll" @scrolltolower="loadMore">
      <view v-if="items.length" class="list">
        <view v-for="item in items" :key="item.id" class="row">
          <view class="row-main">
            <view class="top-left">
              <text class="cust-name">{{ item.customer_name }}</text>
              <text
                class="ch-tag"
                :class="item.channel === 'wx_miniprogram' ? 'wx' : 'off'"
              >
                {{ item.channel === 'wx_miniprogram' ? '小程序' : '线下' }}
              </text>
            </view>
            <text class="amt">{{ formatMoney(item.amount) }}</text>
          </view>

          <view class="meta-row">
            <text class="meta-time">{{ methodLabel(item.method) }} · {{ formatDate(item.paid_at) }}</text>
            <text>{{ item.operator_name || '—' }}</text>
          </view>

          <view v-if="item.allocations && item.allocations.length" class="alloc-wrap">
            <view
              v-for="alloc in item.allocations"
              :key="`${item.id}-${alloc.order_id}`"
              class="alloc-chip"
              @tap="goOrderDetail(alloc.order_id)"
            >
              {{ showAllocAmount(item, alloc) ? `${alloc.order_no} ${formatMoney(alloc.amount)} ›` : `${alloc.order_no} ›` }}
            </view>
          </view>

          <view v-if="item.wx_transaction_id" class="txn-row">
            微信单号：{{ item.wx_transaction_id }}
          </view>

          <view v-if="item.remark" class="remark">{{ item.remark }}</view>
        </view>
      </view>

      <view v-else-if="!loading" class="empty">
        <text class="empty-txt">暂无支付记录</text>
      </view>

      <view v-if="loading" class="loading-tip">加载中...</view>
      <view v-else-if="items.length && !hasMore" class="loading-tip">没有更多了</view>
    </scroll-view>

    <CustomerPickerSheet
      :visible="showCustomerPicker"
      :selected-id="customerId ?? null"
      title="筛选客户"
      @select="onSelectCustomer"
      @close="showCustomerPicker = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { financeApi } from '@/api'
import type { PaymentRecordItem, PaymentRecordAllocation, Customer } from '@/types'
import { formatDate, formatMoney } from '@/utils/format'
import { PAYMENT_METHOD } from '@/utils/dict'
import CustomerPickerSheet from '@/components/CustomerPickerSheet.vue'

const channelTabs = [
  { label: '全部', value: '' },
  { label: '小程序微信支付', value: 'wx_miniprogram' },
  { label: '线下登记', value: 'offline' },
] as const

const datePresets = [
  { label: '全部', value: 'all' },
  { label: '今日', value: 'today' },
  { label: '近7天', value: '7d' },
  { label: '本月', value: 'month' },
  { label: '自定义', value: 'custom' },
] as const

type DatePreset = 'all' | 'today' | '7d' | 'month' | 'custom'

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`
}

function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

const todayStr = formatLocalDate(new Date())

const customerId = ref<number | undefined>(undefined)
const customerName = ref('')
const keyword = ref('')
const channel = ref<'' | 'wx_miniprogram' | 'offline'>('')
const items = ref<PaymentRecordItem[]>([])
const page = ref(1)
const hasMore = ref(false)
const loading = ref(false)

const showCustomerPicker = ref(false)
const datePanelOpen = ref(false)
const datePreset = ref<DatePreset>('all')
const dateFrom = ref('')
const dateTo = ref('')

const customerChipActive = computed(() => !!customerId.value || !!customerName.value)

const customerChipText = computed(() => {
  if (customerName.value) return customerName.value
  if (customerId.value) return `客户 #${customerId.value}`
  return '全部客户'
})

const dateChipText = computed(() => {
  if (datePreset.value === 'all') return '全部日期'
  if (datePreset.value === 'today') return '今日'
  if (datePreset.value === '7d') return '近7天'
  if (datePreset.value === 'month') return '本月'
  const from = dateFrom.value
  const to = dateTo.value
  if (from && to) {
    const sameYear = from.slice(0, 4) === to.slice(0, 4)
    return sameYear ? `${from.slice(5)}~${to.slice(5)}` : `${from}~${to}`
  }
  if (from) return `${from.slice(5)} 起`
  if (to) return `截至 ${to.slice(5)}`
  return '自定义日期'
})

function methodLabel(m: string): string {
  return PAYMENT_METHOD[m] || m
}

function showAllocAmount(item: PaymentRecordItem, alloc: PaymentRecordAllocation): boolean {
  return !(item.allocations.length === 1 && Number(alloc.amount) === Number(item.amount))
}

async function fetchPage(reset: boolean) {
  if (loading.value) return
  const nextPage = reset ? 1 : page.value + 1
  loading.value = true
  try {
    const res = await financeApi.payments({
      customer_id: customerId.value,
      keyword: keyword.value.trim() || undefined,
      channel: channel.value || undefined,
      date_from: dateFrom.value || undefined,
      date_to: dateTo.value || undefined,
      page: nextPage,
      page_size: 20,
    })
    const rows = res.items || []
    items.value = reset ? rows : items.value.concat(rows)
    page.value = nextPage
    hasMore.value = items.value.length < (res.total || 0)
  } finally {
    loading.value = false
  }
}

function reload() {
  fetchPage(true)
}

function loadMore() {
  if (!hasMore.value || loading.value) return
  fetchPage(false)
}

function selectChannel(val: '' | 'wx_miniprogram' | 'offline') {
  if (channel.value === val) return
  channel.value = val
  fetchPage(true)
}

function clearKeyword() {
  keyword.value = ''
  fetchPage(true)
}

function onSelectCustomer(c: Customer) {
  customerId.value = c.id
  customerName.value = c.name
  fetchPage(true)
}

function clearCustomer() {
  customerId.value = undefined
  customerName.value = ''
  fetchPage(true)
}

function toggleDatePanel() {
  datePanelOpen.value = !datePanelOpen.value
}

function selectPreset(val: DatePreset) {
  datePreset.value = val
  if (val === 'custom') return
  const now = new Date()
  if (val === 'all') {
    dateFrom.value = ''
    dateTo.value = ''
  } else if (val === 'today') {
    dateFrom.value = todayStr
    dateTo.value = todayStr
  } else if (val === '7d') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
    dateFrom.value = formatLocalDate(start)
    dateTo.value = todayStr
  } else if (val === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    dateFrom.value = formatLocalDate(start)
    dateTo.value = todayStr
  }
  datePanelOpen.value = false
  fetchPage(true)
}

function onFromChange(e: any) {
  dateFrom.value = e?.detail?.value || ''
  fetchPage(true)
}

function onToChange(e: any) {
  dateTo.value = e?.detail?.value || ''
  fetchPage(true)
}

function clearDate() {
  datePreset.value = 'all'
  dateFrom.value = ''
  dateTo.value = ''
  datePanelOpen.value = false
  fetchPage(true)
}

function goOrderDetail(orderId: number) {
  uni.navigateTo({ url: `/pages/order/detail?id=${orderId}` })
}

onLoad((options) => {
  if (options?.customer_id) {
    customerId.value = Number(options.customer_id) || undefined
  }
  if (options?.customer_name) {
    customerName.value = decodeURIComponent(String(options.customer_name))
  }
  fetchPage(true)
})
</script>

<style scoped lang="scss">
.page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f5f6fa;
}

.filter-head {
  background: #ffffff;
  padding: 12rpx 20rpx 12rpx;
  border-bottom: 1rpx solid #ebeef5;
}

.search-box {
  display: flex;
  align-items: center;
  background: #f2f4f8;
  border-radius: 32rpx;
  padding: 8rpx 20rpx;
}

.search-input {
  flex: 1;
  font-size: 26rpx;
  color: #1f2937;
}

.clear-btn {
  font-size: 26rpx;
  color: #9ca3af;
  padding-left: 16rpx;
}

.tabs {
  display: flex;
  gap: 12rpx;
  margin-top: 10rpx;
}

.tab {
  padding: 6rpx 18rpx;
  border-radius: 24rpx;
  font-size: 24rpx;
  color: #4b5563;
  background: #f3f4f6;
}

.tab.active {
  background: #2563eb;
  color: #ffffff;
  font-weight: 600;
}

.list-scroll {
  flex: 1;
  height: 0;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-top: 10rpx;
}

.filter-chip {
  display: flex;
  align-items: center;
  gap: 6rpx;
  max-width: 320rpx;
  padding: 6rpx 18rpx;
  border-radius: 24rpx;
  border: 1rpx solid transparent;
  font-size: 24rpx;
  color: #4b5563;
  background: #f3f4f6;
}

.filter-chip.active {
  background: #eff6ff;
  color: #2563eb;
  border-color: #bfdbfe;
  font-weight: 600;
}

.chip-txt {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chip-clear {
  flex: none;
  font-size: 22rpx;
  color: #2563eb;
}

.chip-arrow {
  flex: none;
  font-size: 20rpx;
  color: #9ca3af;
}

.date-panel {
  margin-top: 10rpx;
  padding: 12rpx;
  background: #f9fafb;
  border-radius: 12rpx;
}

.preset-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.preset-chip {
  padding: 6rpx 18rpx;
  border-radius: 24rpx;
  font-size: 24rpx;
  color: #4b5563;
  background: #ffffff;
}

.preset-chip.active {
  background: #2563eb;
  color: #ffffff;
  font-weight: 600;
}

.custom-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-top: 12rpx;
}

.date-picker {
  flex: 1;
}

.date-pick {
  width: 100%;
  box-sizing: border-box;
  padding: 8rpx 16rpx;
  background: #ffffff;
  border-radius: 10rpx;
  font-size: 24rpx;
  color: #1f2937;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.date-pick.placeholder {
  color: #9ca3af;
}

.date-sep {
  font-size: 22rpx;
  color: #9ca3af;
}

.list {
  margin: 12rpx 16rpx;
  background: #ffffff;
  border-radius: 14rpx;
  overflow: hidden;
  box-shadow: 0 2rpx 8rpx rgba(15, 23, 42, 0.04);
}

.row {
  padding: 16rpx 20rpx;
  border-bottom: 2rpx solid #e5e7eb;
}

.row:last-child {
  border-bottom: none;
}

.row-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}

.top-left {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.cust-name {
  font-size: 28rpx;
  font-weight: 600;
  color: #111827;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ch-tag {
  font-size: 20rpx;
  line-height: 1.2;
  padding: 2rpx 8rpx;
  border-radius: 6rpx;
  flex: none;
}

.ch-tag.wx {
  background: #e8f8ef;
  color: #07c160;
}

.ch-tag.off {
  background: #f3f4f6;
  color: #6b7280;
}

.amt {
  font-size: 30rpx;
  font-weight: 700;
  color: #15803d;
  flex: none;
  font-variant-numeric: tabular-nums;
}

.meta-row {
  margin-top: 6rpx;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12rpx;
  font-size: 22rpx;
  color: #6b7280;
}

.meta-time {
  font-variant-numeric: tabular-nums;
}

.txn-row {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #6b7280;
  word-break: break-all;
  font-variant-numeric: tabular-nums;
}

.alloc-wrap {
  margin-top: 8rpx;
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}

.alloc-chip {
  font-size: 22rpx;
  line-height: 1.3;
  color: #2563eb;
  background: #eff6ff;
  padding: 3rpx 10rpx;
  border-radius: 6rpx;
  font-variant-numeric: tabular-nums;
}

.remark {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #9ca3af;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty {
  padding: 120rpx 0;
  text-align: center;
}

.empty-txt {
  font-size: 28rpx;
  color: #9ca3af;
}

.loading-tip {
  text-align: center;
  font-size: 24rpx;
  color: #9ca3af;
  padding: 24rpx 0 40rpx;
}
</style>
