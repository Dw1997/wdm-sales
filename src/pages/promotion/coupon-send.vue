<template>
  <view class="coupon-send-page">
    <scroll-view scroll-y class="content">
      <!-- 选择目标客户 -->
      <view class="card">
        <view class="card-hd">
          <text class="card-title">目标客户</text>
          <text v-if="selectedCustomer" class="change-link" @tap="openCustomerPicker">更换 ›</text>
        </view>
        <view v-if="selectedCustomer" class="cust-picked" @tap="openCustomerPicker">
          <view class="cust-avatar">{{ firstChar(selectedCustomer.name) }}</view>
          <view class="cust-info">
            <text class="cust-name">{{ selectedCustomer.name }}</text>
            <text class="cust-sub">
              {{ formatPhone(selectedCustomer.phone) }}
              <template v-if="customerRegionText(selectedCustomer)"> · {{ customerRegionText(selectedCustomer) }}</template>
            </text>
          </view>
        </view>
        <view v-else class="cust-empty" @tap="openCustomerPicker">
          <text class="cust-empty-txt">点击选择要发券的客户</text>
          <text class="cust-empty-arrow">›</text>
        </view>
      </view>

      <!-- 发券方式 -->
      <view class="card">
        <view class="mode-tabs">
          <view
            class="mode-tab"
            :class="{ active: mode === 'template' }"
            @tap="mode = 'template'"
          >选模板发券</view>
          <view
            class="mode-tab"
            :class="{ active: mode === 'custom' }"
            @tap="mode = 'custom'"
          >自定义发券</view>
        </view>

        <!-- 方式一：选已有启用模板 -->
        <view v-if="mode === 'template'" class="tpl-wrap">
          <view v-if="loadingTemplates" class="tpl-loading">加载优惠券模板...</view>
          <view v-else-if="templates.length" class="tpl-list">
            <view
              v-for="tpl in templates"
              :key="tpl.id"
              class="tpl-card"
              :class="{ active: selectedTemplateId === tpl.id }"
              @tap="selectedTemplateId = tpl.id"
            >
              <view class="tpl-left">
                <view class="tpl-amt">
                  <text class="tpl-yen">¥</text>
                  <text class="tpl-num">{{ Number(tpl.amount).toFixed(0) }}</text>
                </view>
                <text class="tpl-cond">
                  {{ Number(tpl.min_order_amount) > 0 ? `满¥${Number(tpl.min_order_amount).toFixed(0)}可用` : '无门槛' }}
                </text>
              </view>
              <view class="tpl-mid">
                <view class="tpl-name-row">
                  <text class="tpl-name">{{ tpl.name }}</text>
                  <text class="tpl-type">{{ couponTypeLabel(tpl.coupon_type) }}</text>
                </view>
                <text class="tpl-valid">{{ formatTemplateValidity(tpl) }}</text>
              </view>
              <view class="tpl-check">{{ selectedTemplateId === tpl.id ? '✓' : '' }}</view>
            </view>
          </view>
          <empty-state
            v-else
            icon="🎟️"
            text="暂无启用中的优惠券模板"
            action="切换自定义发券"
            padding="48rpx 16rpx"
            @action="mode = 'custom'"
          />
        </view>

        <!-- 方式二：自定义发券 -->
        <view v-else class="custom-form">
          <view class="fld">
            <text class="fld-label">券名称 <text class="req">*</text></text>
            <input v-model="customForm.name" class="fld-input" maxlength="64" placeholder="如：老客回馈券、运费补贴" />
          </view>

          <view class="fld">
            <text class="fld-label">券类型 <text class="req">*</text></text>
            <picker :range="couponTypeLabels" :value="couponTypeIdx" @change="onCouponTypeChange">
              <view class="fld-pick">
                <text class="pick-val">{{ couponTypeLabels[couponTypeIdx] }}</text>
                <text class="pick-arrow">›</text>
              </view>
            </picker>
          </view>

          <view class="fld-row">
            <view class="fld fld-half">
              <text class="fld-label">面额（元）<text class="req">*</text></text>
              <input v-model="customForm.amount" class="fld-input" type="digit" placeholder="如 20" />
            </view>
            <view class="fld fld-half">
              <text class="fld-label">满减门槛（0 为无门槛）</text>
              <input v-model="customForm.minOrderAmount" class="fld-input" type="digit" placeholder="0" />
            </view>
          </view>

          <view class="fld">
            <text class="fld-label">有效期方式</text>
            <view class="valid-tabs">
              <view
                class="valid-tab"
                :class="{ active: customForm.validityType === 'fixed_days' }"
                @tap="customForm.validityType = 'fixed_days'"
              >领取后按天数</view>
              <view
                class="valid-tab"
                :class="{ active: customForm.validityType === 'fixed_range' }"
                @tap="customForm.validityType = 'fixed_range'"
              >固定日期范围</view>
            </view>
          </view>

          <view v-if="customForm.validityType === 'fixed_days'" class="fld">
            <text class="fld-label">有效天数 <text class="req">*</text></text>
            <input v-model="customForm.validDays" class="fld-input" type="number" placeholder="如 30" />
          </view>

          <view v-else class="fld-row">
            <view class="fld fld-half">
              <text class="fld-label">开始日期 <text class="req">*</text></text>
              <picker mode="date" :value="customForm.validFromDate" @change="onValidFromChange">
                <view class="fld-pick">
                  <text class="pick-val">{{ customForm.validFromDate }}</text>
                  <text class="pick-arrow">›</text>
                </view>
              </picker>
            </view>
            <view class="fld fld-half">
              <text class="fld-label">结束日期 <text class="req">*</text></text>
              <picker mode="date" :value="customForm.validToDate" @change="onValidToChange">
                <view class="fld-pick">
                  <text class="pick-val">{{ customForm.validToDate }}</text>
                  <text class="pick-arrow">›</text>
                </view>
              </picker>
            </view>
          </view>
        </view>
      </view>

      <!-- 发放张数与备注 -->
      <view class="card">
        <view class="qty-line">
          <view>
            <text class="card-title">发放张数</text>
            <text class="qty-hint">单次最多 10 张</text>
          </view>
          <view class="qty-ctrl">
            <view class="qty-btn minus" :class="{ disabled: quantity <= 1 }" @tap="stepQty(-1)">−</view>
            <text class="qty-val">{{ quantity }}</text>
            <view class="qty-btn plus" :class="{ disabled: quantity >= 10 }" @tap="stepQty(1)">+</view>
          </view>
        </view>

        <view class="fld" style="margin-top: 20rpx; margin-bottom: 0;">
          <text class="fld-label">发放备注（选填）</text>
          <textarea
            v-model="issueRemark"
            class="fld-textarea"
            maxlength="200"
            placeholder="如：补发上次运费差额、新店开业关怀"
          />
        </view>
      </view>
    </scroll-view>

    <!-- 底部发送按钮 -->
    <view class="bottom-bar">
      <button class="btn-primary submit-btn" :loading="submitting" :disabled="submitting" @tap="onSubmit">
        确认发送优惠券
      </button>
    </view>

    <!-- 客户搜索选择抽屉 -->
    <customer-picker-sheet
      :visible="pickerVisible"
      :selected-id="selectedCustomer?.id ?? null"
      title="选择目标客户"
      @select="pickCustomer"
      @close="pickerVisible = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import EmptyState from '@/components/EmptyState.vue'
import CustomerPickerSheet from '@/components/CustomerPickerSheet.vue'
import {
  couponApi,
  customerApi,
  type CouponIssuePayload,
  type CouponTemplate,
  type CouponType,
  type CouponValidityType,
} from '@/api'
import { useAuthStore } from '@/stores/auth'
import { COUPON_TYPE } from '@/utils/dict'
import { formatPhone } from '@/utils/format'
import type { Customer } from '@/types'

const auth = useAuthStore()

const selectedCustomer = ref<Customer | null>(null)
const mode = ref<'template' | 'custom'>('template')
const templates = ref<CouponTemplate[]>([])
const loadingTemplates = ref(false)
const selectedTemplateId = ref<number | null>(null)

const couponTypeOpts: { value: CouponType; label: string }[] = [
  { value: 'festival', label: COUPON_TYPE.festival },
  { value: 'freight_subsidy', label: COUPON_TYPE.freight_subsidy },
  { value: 'diff_subsidy', label: COUPON_TYPE.diff_subsidy },
  { value: 'referral_reward', label: COUPON_TYPE.referral_reward },
]
const couponTypeLabels = couponTypeOpts.map((o) => o.label)

function formatDateYmd(offsetDays = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const customForm = reactive<{
  name: string
  couponType: CouponType
  amount: string
  minOrderAmount: string
  validityType: CouponValidityType
  validDays: string
  validFromDate: string
  validToDate: string
}>({
  name: '',
  couponType: 'festival',
  amount: '',
  minOrderAmount: '0',
  validityType: 'fixed_days',
  validDays: '30',
  validFromDate: formatDateYmd(0),
  validToDate: formatDateYmd(30),
})

const couponTypeIdx = computed(() =>
  Math.max(0, couponTypeOpts.findIndex((o) => o.value === customForm.couponType)),
)

const quantity = ref(1)
const issueRemark = ref('')
const submitting = ref(false)

// 客户搜索抽屉
const pickerVisible = ref(false)

function firstChar(name: string): string {
  return (name || '').trim().charAt(0) || '?'
}

function customerRegionText(c: Customer): string {
  return c.town || c.district || c.city || ''
}

function couponTypeLabel(t: string): string {
  return COUPON_TYPE[t] || t
}

function formatTemplateValidity(tpl: CouponTemplate): string {
  if (tpl.validity_type === 'fixed_days') {
    return `领取后 ${tpl.valid_days || 0} 天内有效`
  }
  const from = (tpl.valid_from || '').slice(0, 10)
  const to = (tpl.valid_to || '').slice(0, 10)
  return from && to ? `${from} 至 ${to}` : '固定有效期'
}

function onCouponTypeChange(e: { detail: { value: number | string } }) {
  const opt = couponTypeOpts[Number(e.detail.value)]
  if (opt) customForm.couponType = opt.value
}

function onValidFromChange(e: { detail: { value: string } }) {
  customForm.validFromDate = e.detail.value
}

function onValidToChange(e: { detail: { value: string } }) {
  customForm.validToDate = e.detail.value
}

function stepQty(delta: number) {
  const next = quantity.value + delta
  if (next >= 1 && next <= 10) quantity.value = next
}

async function loadTemplates() {
  loadingTemplates.value = true
  try {
    const res = await couponApi.templates({ status: 'active', page: 1, page_size: 100 })
    templates.value = res.items || []
    if (templates.value.length && !selectedTemplateId.value) {
      selectedTemplateId.value = templates.value[0].id
    }
  } catch {
    templates.value = []
  } finally {
    loadingTemplates.value = false
  }
}

function openCustomerPicker() {
  pickerVisible.value = true
}

function pickCustomer(c: Customer) {
  selectedCustomer.value = c
}

async function onSubmit() {
  if (!selectedCustomer.value) {
    uni.showToast({ title: '请先选择目标客户', icon: 'none' })
    return
  }

  let payload: CouponIssuePayload
  if (mode.value === 'template') {
    if (!selectedTemplateId.value) {
      uni.showToast({ title: '请选择一个优惠券模板', icon: 'none' })
      return
    }
    payload = {
      template_id: selectedTemplateId.value,
      target_type: 'customers',
      customer_ids: [selectedCustomer.value.id],
      quantity_per_customer: quantity.value,
      issue_remark: issueRemark.value.trim() || undefined,
    }
  } else {
    const name = customForm.name.trim()
    const amount = Number(customForm.amount)
    const minOrderAmount = Number(customForm.minOrderAmount || 0)
    if (!name) {
      uni.showToast({ title: '请填写券名称', icon: 'none' })
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      uni.showToast({ title: '请填写有效的面额', icon: 'none' })
      return
    }
    if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) {
      uni.showToast({ title: '满减门槛不能小于 0', icon: 'none' })
      return
    }
    payload = {
      name,
      coupon_type: customForm.couponType,
      amount: Math.round(amount * 100) / 100,
      min_order_amount: Math.round(minOrderAmount * 100) / 100,
      validity_type: customForm.validityType,
      target_type: 'customers',
      customer_ids: [selectedCustomer.value.id],
      quantity_per_customer: quantity.value,
      issue_remark: issueRemark.value.trim() || undefined,
    }
    if (customForm.validityType === 'fixed_days') {
      const days = Number(customForm.validDays)
      if (!Number.isInteger(days) || days < 1 || days > 3650) {
        uni.showToast({ title: '有效天数请填 1 ~ 3650 的整数', icon: 'none' })
        return
      }
      payload.valid_days = days
    } else {
      if (!customForm.validFromDate || !customForm.validToDate || customForm.validToDate < customForm.validFromDate) {
        uni.showToast({ title: '结束日期需晚于或等于开始日期', icon: 'none' })
        return
      }
      payload.valid_from = `${customForm.validFromDate}T00:00:00`
      payload.valid_to = `${customForm.validToDate}T23:59:59`
    }
  }

  submitting.value = true
  try {
    const res = await couponApi.issue(payload)
    uni.showToast({
      title: `已向「${selectedCustomer.value.name}」发放 ${res.issued_coupon_count} 张`,
      icon: 'none',
    })
    selectedCustomer.value = null
    quantity.value = 1
    issueRemark.value = ''
    if (mode.value === 'custom') {
      customForm.name = ''
      customForm.amount = ''
    }
  } finally {
    submitting.value = false
  }
}

onLoad((opts: any) => {
  if (!auth.isAdmin) {
    uni.showToast({ title: '仅管理员可发送优惠券', icon: 'none' })
    setTimeout(() => uni.navigateBack(), 600)
    return
  }
  void loadTemplates()
  if (opts?.customer_id) {
    customerApi
      .get(Number(opts.customer_id))
      .then((c) => {
        selectedCustomer.value = c
      })
      .catch(() => undefined)
  }
})
</script>

<style lang="scss" scoped>
.coupon-send-page {
  min-height: 100vh;
  background: #f5f5f7;
  padding-bottom: 132rpx;
  box-sizing: border-box;
}
.content {
  height: calc(100vh - var(--window-top, 0px) - 132rpx);
}
.card {
  background: #fff;
  margin: 16rpx;
  border-radius: 16rpx;
  padding: 24rpx;
}
.card-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16rpx;
}
.card-title {
  font-size: 28rpx;
  font-weight: 600;
  color: #1f2937;
  display: block;
}
.change-link {
  font-size: 24rpx;
  color: $uni-color-primary;
  font-weight: 500;
}
.cust-picked {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 16rpx;
  background: #f4f7fc;
  border-radius: 12rpx;
}
.cust-avatar {
  width: 72rpx;
  height: 72rpx;
  border-radius: 18rpx;
  background: rgba(37, 99, 235, 0.12);
  color: $uni-color-primary;
  font-size: 30rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
.cust-info {
  flex: 1;
  min-width: 0;
}
.cust-name {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
  color: #1f2937;
}
.cust-sub {
  display: block;
  margin-top: 4rpx;
  font-size: 22rpx;
  color: #6b7280;
}
.cust-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24rpx 20rpx;
  background: #f9fafb;
  border: 2rpx dashed #d1d5db;
  border-radius: 12rpx;
}
.cust-empty-txt {
  font-size: 26rpx;
  color: #6b7280;
}
.cust-empty-arrow {
  font-size: 32rpx;
  color: #9ca3af;
}
.mode-tabs {
  display: flex;
  background: #f3f4f6;
  border-radius: 12rpx;
  padding: 6rpx;
  margin-bottom: 20rpx;
}
.mode-tab {
  flex: 1;
  text-align: center;
  padding: 14rpx 0;
  font-size: 26rpx;
  font-weight: 600;
  color: #6b7280;
  border-radius: 10rpx;
}
.mode-tab.active {
  background: #fff;
  color: $uni-color-primary;
  box-shadow: 0 2rpx 8rpx rgba(15, 23, 42, 0.06);
}
.tpl-loading {
  text-align: center;
  padding: 48rpx 0;
  font-size: 24rpx;
  color: #9ca3af;
}
.tpl-list {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.tpl-card {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 18rpx 20rpx;
  border-radius: 14rpx;
  background: #f9fafb;
  border: 2rpx solid #eef2f7;
}
.tpl-card.active {
  background: rgba(37, 99, 235, 0.05);
  border-color: $uni-color-primary;
}
.tpl-left {
  width: 132rpx;
  flex: none;
  text-align: center;
  border-right: 2rpx dashed #e5e7eb;
  padding-right: 14rpx;
}
.tpl-amt {
  color: #dc2626;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.tpl-yen {
  font-size: 22rpx;
}
.tpl-num {
  font-size: 38rpx;
}
.tpl-cond {
  display: block;
  margin-top: 2rpx;
  font-size: 19rpx;
  color: #6b7280;
}
.tpl-mid {
  flex: 1;
  min-width: 0;
}
.tpl-name-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.tpl-name {
  font-size: 27rpx;
  font-weight: 600;
  color: #1f2937;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tpl-type {
  flex: none;
  font-size: 18rpx;
  color: $uni-color-primary;
  background: rgba(37, 99, 235, 0.1);
  padding: 2rpx 8rpx;
  border-radius: 6rpx;
}
.tpl-valid {
  display: block;
  margin-top: 6rpx;
  font-size: 21rpx;
  color: #9ca3af;
}
.tpl-check {
  width: 36rpx;
  text-align: center;
  font-size: 30rpx;
  font-weight: 700;
  color: $uni-color-primary;
  flex: none;
}
.fld {
  margin-bottom: 20rpx;
}
.fld-label {
  display: block;
  font-size: 24rpx;
  color: #6b7280;
  margin-bottom: 10rpx;
  font-weight: 500;
}
.req {
  color: #ef4444;
}
.fld-input {
  width: 100%;
  height: 76rpx;
  padding: 0 20rpx;
  background: #fbfcfe;
  border: 2rpx solid #e5e7eb;
  border-radius: 12rpx;
  font-size: 26rpx;
  color: #1f2937;
  box-sizing: border-box;
}
.fld-textarea {
  width: 100%;
  height: 120rpx;
  padding: 16rpx 20rpx;
  background: #fbfcfe;
  border: 2rpx solid #e5e7eb;
  border-radius: 12rpx;
  font-size: 26rpx;
  color: #1f2937;
  box-sizing: border-box;
}
.fld-row {
  display: flex;
  gap: 16rpx;
}
.fld-half {
  flex: 1;
  min-width: 0;
}
.fld-pick {
  height: 76rpx;
  padding: 0 20rpx;
  background: #fbfcfe;
  border: 2rpx solid #e5e7eb;
  border-radius: 12rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-sizing: border-box;
}
.pick-val {
  font-size: 26rpx;
  color: #1f2937;
}
.pick-arrow {
  font-size: 30rpx;
  color: #9ca3af;
}
.valid-tabs {
  display: flex;
  gap: 12rpx;
}
.valid-tab {
  flex: 1;
  text-align: center;
  padding: 14rpx 0;
  font-size: 24rpx;
  color: #4b5563;
  background: #f3f4f6;
  border-radius: 10rpx;
  border: 2rpx solid transparent;
}
.valid-tab.active {
  background: rgba(37, 99, 235, 0.08);
  border-color: $uni-color-primary;
  color: $uni-color-primary;
  font-weight: 600;
}
.qty-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.qty-hint {
  display: block;
  margin-top: 4rpx;
  font-size: 21rpx;
  color: #9ca3af;
}
.qty-ctrl {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.qty-btn {
  width: 48rpx;
  height: 48rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: 600;
  line-height: 1;
  box-sizing: border-box;
}
.qty-btn.minus {
  border: 2rpx solid $uni-color-primary;
  color: $uni-color-primary;
  background: #fff;
}
.qty-btn.plus {
  background: $uni-color-primary;
  color: #fff;
}
.qty-btn.disabled {
  opacity: 0.4;
}
.qty-val {
  min-width: 44rpx;
  text-align: center;
  font-size: 28rpx;
  font-weight: 600;
  color: #1f2937;
  font-variant-numeric: tabular-nums;
}
.bottom-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  background: #fff;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom, 0px));
  box-shadow: 0 -4rpx 16rpx rgba(0, 0, 0, 0.06);
}
.submit-btn {
  width: 100%;
  height: 84rpx;
  line-height: 84rpx;
  font-size: 28rpx;
  font-weight: 600;
}
</style>
