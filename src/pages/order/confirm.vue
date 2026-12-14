<template>
  <view class="confirm-page">
    <scroll-view scroll-y class="content">
      <view class="customer-card">
        <view class="card-header">
          <text class="card-title">下单客户</text>
        </view>
        <view class="cust-info">
          <text class="shop-name">{{ cart.customerName }}</text>
          <text v-if="customer?.phone" class="cust-phone" @tap="callCustomer">{{ formatPhone(customer.phone) }}</text>
        </view>
        <view v-if="address" class="cust-addr">
          <text>📍 {{ address }}</text>
        </view>
      </view>

      <view v-if="account" class="credit-card">
        <view class="card-title">账期信息</view>
        <view class="credit-row">
          <view class="credit-item">
            <text class="credit-label">授信额度</text>
            <text class="credit-value">{{ formatMoney(account.effective_credit) }}</text>
          </view>
          <view class="credit-item">
            <text class="credit-label">已欠</text>
            <text class="credit-value text-danger">{{ formatMoney(account.ar_balance) }}</text>
          </view>
          <view class="credit-item">
            <text class="credit-label">本单</text>
            <text class="credit-value text-warning">{{ formatMoney(cart.totalAmount) }}</text>
          </view>
        </view>
        <view v-if="overCredit" class="credit-warn">
          <text v-if="auth.isAdmin">⚠️ 超出授信额度，可以提交，仅提示</text>
          <text v-else>⚠️ 超出授信额度，提交后需管理员审批</text>
        </view>
        <view v-if="toNum(account.overdue_amount) > 0" class="credit-warn overdue">
          <text>⚠️ 当前逾期 {{ formatMoney(account.overdue_amount) }}，最长 {{ account.max_overdue_days }} 天</text>
        </view>
      </view>

      <view class="items-card">
        <view class="card-title">商品明细（{{ formatQty(cart.totalCount) }} 件）</view>
        <view v-for="(item, i) in cart.items" :key="i" class="item-row">
          <view class="item-info">
            <view class="item-head">
              <text class="item-name">{{ item.spuName }}</text>
              <text v-if="canOverride" class="edit-price" @tap="openPriceEditor(item)">
                {{ auth.isAdmin ? '改价/成本' : '改价' }}
              </text>
            </view>
            <view class="item-calc-row">
              <text v-if="item.manual" class="manual-tag">[手改]</text>
              <text class="unit-price" :class="{ 'is-below': cart.isBelowMin(item) }">
                {{ formatMoney(item.price) }}/{{ item.unit }}
              </text>
              <text class="calc-op"> × {{ formatQty(item.quantity) }}{{ item.unit }} = </text>
              <text class="line-amount">{{ formatMoney(item.amount) }}</text>
            </view>
            <view class="item-sub-info">
              <text v-if="item.spec && item.spec !== item.unit" class="item-spec">{{ item.spec }}</text>
              <text class="item-min-price">最低售价 {{ formatMoney(item.minPrice) }}</text>
              <text v-if="auth.isAdmin && item.costPrice !== undefined" class="item-cost-price">
                <text v-if="item.manualCost" class="manual-cost-tag">[手改成本] </text>成本 {{ formatMoney(item.costPrice) }}
              </text>
            </view>
            <text v-if="cart.isBelowMin(item)" class="below-min-tag">
              低于最低售价（最低 {{ formatMoney(item.minPrice) }}）
            </text>
          </view>
        </view>
        <view v-if="cart.hasBelowMin" class="credit-warn overdue">
          <text v-if="auth.isAdmin">⚠️ 存在低于最低售价的商品，管理员提交将直接生效（仅提示）</text>
          <text v-else>⚠️ 存在低于最低售价的商品，提交后需管理员审批</text>
        </view>
        <view class="total-row">
          <text class="total-label">商品合计</text>
          <text class="total-amount">{{ formatMoney(cart.totalAmount) }}</text>
        </view>
        <view
          v-if="deliveryMode !== 'pickup' && availableCoupons.length > 0"
          class="total-row coupon-pick-row"
          @tap="showCouponModal = true"
        >
          <text class="total-label">优惠券</text>
          <text v-if="couponDeduct > 0" class="coupon-val">-{{ formatMoney(couponDeduct) }}（{{ selectedCoupon?.name }}） ›</text>
          <text v-else class="coupon-hint">{{ usableCoupons.length }} 张可用，点击帮客户勾选 ›</text>
        </view>
      </view>

      <view class="form-card">
        <view class="form-item">
          <text class="form-label">配送方式</text>
          <view class="mode-tabs">
            <view
              v-for="opt in deliveryOpts"
              :key="opt.value"
              class="mode-tab"
              :class="{ active: deliveryMode === opt.value }"
              @tap="deliveryMode = opt.value"
            >
              <text class="mode-label">{{ opt.label }}</text>
            </view>
          </view>
          <text v-if="deliveryMode === 'route' && cart.routeTripId" class="mode-hint">已绑定询单趟次</text>
          <text v-if="deliveryMode === 'route' && !cart.routeTripId" class="mode-hint">
            不指定趟次时，后端按"两天内有没有车经过"自动挂趟或进待排车
          </text>
          <text v-if="deliveryMode === 'pickup'" class="mode-hint pickup-hint">
            现场提货提交后直接完成送达，不支持使用优惠券与合并订单
          </text>
        </view>

        <view v-if="auth.isAdmin && deliveryMode !== 'pickup'" class="form-item">
          <text class="form-label">配送状态</text>
          <view class="mode-tabs">
            <view class="mode-tab" :class="{ active: !markDelivered }" @tap="markDelivered = false">
              <text class="mode-label">待配送</text>
            </view>
            <view class="mode-tab" :class="{ active: markDelivered }" @tap="markDelivered = true">
              <text class="mode-label">已送达（送完补录）</text>
            </view>
          </view>
          <text v-if="markDelivered" class="mode-hint">
            保存即按全额送达，自动扣库存并记入应收，不排车不合并
          </text>
        </view>

        <template v-if="deliveryMode === 'freight'">
          <view v-if="freightLines.length > 0" class="form-item">
            <text class="form-label">物流线路（选填）</text>
            <view class="mode-tabs">
              <view
                class="mode-tab"
                :class="{ active: selectedFreightLineId === null }"
                @tap="selectedFreightLineId = null"
              >
                <text class="mode-label">不指定（自动/待分）</text>
              </view>
              <view
                v-for="line in freightLines"
                :key="line.id"
                class="mode-tab"
                :class="{ active: selectedFreightLineId === line.id }"
                @tap="selectedFreightLineId = line.id"
              >
                <text class="mode-label">{{ line.name }}</text>
              </view>
            </view>
            <text class="mode-hint">未设置客户送货地点时，可直接点选物流线路，或不选直接下单</text>
          </view>
          <view class="form-item">
            <text class="form-label">运费方式</text>
            <view class="mode-tabs">
              <view
                v-for="opt in freightOpts"
                :key="opt.value"
                class="mode-tab"
                :class="{ active: freightMode === opt.value }"
                @tap="freightMode = opt.value"
              >
                <text class="mode-label">{{ opt.label }}</text>
              </view>
            </view>
          </view>
          <view v-if="freightMode !== 'customer_paid'" class="form-item">
            <text class="form-label">运费金额（可留空，按 0 元提交）</text>
            <input v-model="freightCost" class="form-input" type="digit" placeholder="0.00" />
          </view>
        </template>

        <view class="form-item">
          <text class="form-label">备注</text>
          <textarea v-model="remark" class="form-textarea" placeholder="选填，如：客户要求本周三前送达" maxlength="200" />
        </view>
      </view>
    </scroll-view>

    <view class="bottom-bar">
      <view class="amount-wrap">
        <text class="amount-label">应付{{ couponDeduct > 0 ? `（已减 ${formatMoney(couponDeduct)}）` : '' }}</text>
        <text class="amount">{{ formatMoney(netPayable) }}</text>
      </view>
      <view class="bottom-ops">
        <button class="hold-btn" :disabled="submitting" @tap="onHold">挂起</button>
        <button class="btn-primary submit-btn" :loading="submitting" @tap="onSubmit">提交订单</button>
      </view>
    </view>

    <!-- 优惠券选择弹窗 -->
    <view v-if="showCouponModal" class="modal-mask" @tap.self="showCouponModal = false">
      <view class="modal">
        <text class="modal-title">为客户选择优惠券</text>
        <scroll-view scroll-y style="max-height: 520rpx; margin: 16rpx 0;">
          <view
            v-for="cp in evaluatedCoupons"
            :key="cp.id"
            class="cp-opt"
            :class="{ active: selectedCouponId === cp.id, disabled: !cp.usable }"
            @tap="pickCoupon(cp)"
          >
            <view class="cp-opt-l">
              <text class="cp-opt-name">{{ cp.name }}</text>
              <text class="cp-opt-sub">减 ¥{{ Number(cp.amount).toFixed(2) }} · {{ Number(cp.min_order_amount) > 0 ? `满¥${Number(cp.min_order_amount).toFixed(0)}` : '无门槛' }}</text>
              <text v-if="!cp.usable" class="cp-opt-err">{{ cp.unusable_reason }}</text>
            </view>
            <text class="cp-opt-mark">{{ selectedCouponId === cp.id ? '✓' : '' }}</text>
          </view>
        </scroll-view>
        <view class="modal-actions">
          <button class="btn-outline modal-btn" @tap="clearCoupon">不使用</button>
          <button class="btn-primary modal-btn" @tap="showCouponModal = false">确定</button>
        </view>
      </view>
    </view>

    <price-input-modal
      :visible="Boolean(editing)"
      :price="editing?.price ?? 0"
      :quote-price="editing?.quotePrice ?? 0"
      :min-price="editing?.minPrice ?? 0"
      :show-cost="auth.isAdmin"
      :cost-price="editing?.costPrice ?? null"
      :quote-cost-price="editing?.quoteCostPrice ?? null"
      :title="editing ? `${editing.spuName} · ${editing.spec}` : ''"
      :unit="editing?.unit ?? ''"
      @confirm="savePrice"
      @reset="resetPrice"
      @close="editing = null"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import PriceInputModal from '@/components/PriceInputModal.vue'
import { useCartStore, type CartItem } from '@/stores/cart'
import { useAuthStore } from '@/stores/auth'
import { couponApi, customerApi, freightApi, orderApi, type AvailableCoupon, type CreateOrderItem } from '@/api'
import { FREIGHT_MODE } from '@/utils/dict'
import { formatMoney, formatPhone, formatQty, toNum } from '@/utils/format'
import type { Customer, CustomerAccount, DeliveryMode, FreightLine, FreightMode } from '@/types'

const cart = useCartStore()
const auth = useAuthStore()
const customer = ref<Customer | null>(null)
const account = ref<CustomerAccount | null>(null)
const deliveryMode = ref<DeliveryMode | 'pickup'>('route')
const freightMode = ref<Exclude<FreightMode, 'none'>>('deduct')
const freightCost = ref('')
const markDelivered = ref(false)
const remark = ref('')
const submitting = ref(false)
const editing = ref<CartItem | null>(null)
const availableCoupons = ref<AvailableCoupon[]>([])
const selectedCouponId = ref<number | null>(null)
const showCouponModal = ref(false)
const freightLines = ref<FreightLine[]>([])
const selectedFreightLineId = ref<number | null>(null)

const evaluatedCoupons = computed(() => {
  const total = cart.totalAmount
  return availableCoupons.value.map((c) => {
    const threshold = Number(c.min_order_amount || 0)
    const face = Number(c.amount || 0)
    const usable = total >= threshold
    return {
      ...c,
      usable,
      unusable_reason: usable ? null : `还差 ${(threshold - total).toFixed(2)} 元可用`,
      deduct: usable ? Math.min(face, total) : 0,
    }
  })
})
const usableCoupons = computed(() => evaluatedCoupons.value.filter((c) => c.usable))
const selectedCoupon = computed(() => usableCoupons.value.find((c) => c.id === selectedCouponId.value) || null)
const couponDeduct = computed(() =>
  deliveryMode.value === 'pickup' || !selectedCoupon.value ? 0 : selectedCoupon.value.deduct,
)
const netPayable = computed(() => Math.max(0, cart.totalAmount - couponDeduct.value))

function pickCoupon(cp: { id: number; usable: boolean }) {
  if (!cp.usable) return
  selectedCouponId.value = cp.id
  showCouponModal.value = false
}

function clearCoupon() {
  selectedCouponId.value = null
  showCouponModal.value = false
}

const deliveryOpts: { value: DeliveryMode | 'pickup'; label: string }[] = [
  { value: 'route', label: '跟车送' },
  { value: 'freight', label: '物流' },
  { value: 'local', label: '城区自送' },
  { value: 'pickup', label: '现场提货' },
]
const freightOpts = (['deduct', 'store_paid', 'customer_paid'] as const).map((value) => ({
  value,
  label: FREIGHT_MODE[value],
}))

const canOverride = computed(() => auth.can('order.price_override') || auth.isAdmin)
const address = computed(() => {
  if (!customer.value) return ''
  const c = customer.value
  return [c.town, c.address, c.detail_address].filter(Boolean).join(' ') || ''
})
const overCredit = computed(() => {
  if (!account.value) return false
  return toNum(account.value.ar_balance) + netPayable.value > toNum(account.value.effective_credit)
})
const willNeedApproval = computed(() => !auth.isAdmin && (overCredit.value || cart.hasBelowMin))

function callCustomer() {
  if (customer.value?.phone) uni.makePhoneCall({ phoneNumber: customer.value.phone })
}

function openPriceEditor(item: CartItem) {
  editing.value = item
}

function savePrice(price: number, costPrice?: number | null) {
  if (!editing.value) return
  const item = editing.value
  const priceChanged = price !== item.price
  if (priceChanged) {
    cart.updatePrice(item, price)
  }
  if (auth.isAdmin && costPrice !== undefined && costPrice !== null) {
    cart.updateCostPrice(item, costPrice)
  }
  editing.value = null
  if (priceChanged && price < item.minPrice) {
    uni.showToast({
      title: auth.isAdmin ? '提示：已低于最低售价' : '低于最低售价，提交后需管理员审批',
      icon: 'none',
    })
  }
}

function resetPrice() {
  if (!editing.value) return
  cart.resetPrice(editing.value)
  if (auth.isAdmin) cart.resetCostPrice(editing.value)
  editing.value = null
}

function onHold() {
  if (cart.isEmpty || !cart.customerId) return
  const held = cart.holdCurrentOrder()
  if (held) {
    uni.showToast({ title: '已挂起，可随时恢复', icon: 'none' })
    setTimeout(() => uni.navigateBack(), 400)
  }
}

async function load() {
  if (!cart.customerId) {
    uni.showToast({ title: '请先选择客户', icon: 'none' })
    setTimeout(() => uni.navigateBack(), 800)
    return
  }
  customer.value = await customerApi.get(cart.customerId)
  deliveryMode.value = customer.value.default_delivery_mode
  freightMode.value = customer.value.default_freight_mode
  if (customer.value.freight_line_id) {
    selectedFreightLineId.value = customer.value.freight_line_id
  }
  if (auth.isAdmin) {
    void cart.ensureCostPrices()
  }
  freightApi
    .lines(true)
    .then((list) => (freightLines.value = list || []))
    .catch(() => undefined)
  customerApi
    .account(cart.customerId)
    .then((a) => (account.value = a))
    .catch(() => undefined)
  couponApi
    .customerAvailable(cart.customerId, cart.totalAmount.toFixed(2))
    .then((res) => {
      availableCoupons.value = res.items || []
    })
    .catch(() => undefined)
}

async function findMergeTarget(): Promise<number | undefined> {
  try {
    const res = await orderApi.list({
      customer_id: cart.customerId,
      status: 'pending',
      page: 1,
      page_size: 5,
    })
    return res.items[0]?.id
  } catch {
    return undefined
  }
}

function askMerge(targetId: number, count: number): Promise<number | undefined> {
  return new Promise((resolve) => {
    uni.showModal({
      title: '该客户已有待配送订单',
      content: `共有 ${count} 张待配送订单。合并到最近一张，还是新建订单？`,
      confirmText: '合并',
      cancelText: '新建',
      success: (res) => resolve(res.confirm ? targetId : undefined),
      fail: () => resolve(undefined),
    })
  })
}

async function onSubmit() {
  if (cart.isEmpty || !cart.customerId) {
    uni.showToast({ title: '购物车为空', icon: 'none' })
    return
  }
  submitting.value = true
  try {
    const isPickup = deliveryMode.value === 'pickup'
    const isDelivered = auth.isAdmin && !isPickup && markDelivered.value

    let mergeInto: number | undefined
    if (!willNeedApproval.value && !isPickup && !isDelivered) {
      const targetId = await findMergeTarget()
      if (targetId) {
        const count = (await orderApi.list({ customer_id: cart.customerId, status: 'pending', page: 1, page_size: 1 })).total
        mergeInto = await askMerge(targetId, count)
      }
    }

    const items: CreateOrderItem[] = cart.items.map((it) => {
      const line: CreateOrderItem = { sku_id: it.sku.id, quantity: it.quantity }
      if (it.manual) line.unit_price = it.price
      if (auth.isAdmin && it.manualCost && it.costPrice !== undefined) {
        line.cost_price = it.costPrice
      }
      return line
    })

    const result = await orderApi.create({
      customer_id: cart.customerId,
      source: isPickup ? 'counter' : cart.source,
      delivery_mode: deliveryMode.value,
      items,
      remark: remark.value || undefined,
      route_trip_id:
        !isDelivered && deliveryMode.value === 'route' ? cart.routeTripId ?? undefined : undefined,
      freight_mode: deliveryMode.value === 'freight' ? freightMode.value : undefined,
      freight_line_id:
        deliveryMode.value === 'freight' && selectedFreightLineId.value
          ? selectedFreightLineId.value
          : undefined,
      freight_cost:
        deliveryMode.value === 'freight' && freightMode.value !== 'customer_paid'
          ? Number(freightCost.value || 0)
          : undefined,
      merge_into_order_id: !isPickup && !isDelivered ? mergeInto : undefined,
      customer_coupon_id:
        !isPickup && !mergeInto && selectedCoupon.value ? selectedCoupon.value.id : undefined,
      mark_delivered: isDelivered ? true : undefined,
    })

    const orderId = result.order.id
    const pendingApproval = result.order.status === 'pending_approval'
    cart.clear()
    uni.showToast({
      title: pendingApproval
        ? '已提交，等待管理员审批'
        : isPickup || isDelivered
          ? '订单已创建并送达'
          : '订单已创建',
      icon: pendingApproval ? 'none' : 'success',
    })
    if (result.warnings?.length) {
      await new Promise<void>((resolve) =>
        uni.showModal({
          title: '提示',
          content: result.warnings!.map((w) => w.message || w.code).join('\n'),
          showCancel: false,
          success: () => resolve(),
          fail: () => resolve(),
        }),
      )
      uni.redirectTo({ url: `/pages/order/detail?id=${orderId}` })
    } else {
      setTimeout(() => {
        uni.redirectTo({ url: `/pages/order/detail?id=${orderId}` })
      }, 600)
    }
  } finally {
    submitting.value = false
  }
}

onLoad(load)
</script>

<style lang="scss" scoped>
.confirm-page { min-height: 100vh; background: #f5f5f7; padding-bottom: 120rpx; }
.content { height: calc(100vh - 120rpx); }
.customer-card, .credit-card, .items-card, .form-card { background: #fff; margin: 16rpx; border-radius: 16rpx; padding: 24rpx; }
.card-title { font-size: 28rpx; font-weight: 600; color: #1f2937; margin-bottom: 16rpx; display: block; }
.cust-info { display: flex; align-items: baseline; gap: 16rpx; margin-bottom: 8rpx; }
.shop-name { font-size: 32rpx; font-weight: 600; color: #1f2937; }
.cust-phone { font-size: 26rpx; color: #6b7280; font-variant-numeric: tabular-nums; }
.cust-addr { font-size: 24rpx; color: #6b7280; }
.credit-row { display: flex; justify-content: space-around; }
.credit-item { text-align: center; }
.credit-label { display: block; font-size: 22rpx; color: #9ca3af; margin-bottom: 4rpx; }
.credit-value { display: block; font-size: 28rpx; font-weight: 600; font-variant-numeric: tabular-nums; }
.credit-warn { background: rgba(234, 88, 12, 0.08); color: #ea580c; padding: 12rpx 16rpx; border-radius: 8rpx; font-size: 24rpx; margin-top: 16rpx; text-align: center; }
.credit-warn.overdue { background: rgba(220, 38, 38, 0.08); color: #dc2626; }
.item-row { padding: 16rpx 0; border-bottom: 2rpx solid #f3f4f6; &:last-of-type { border-bottom: none; } }
.item-info { width: 100%; min-width: 0; }
.item-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.item-name { flex: 1; min-width: 0; font-size: 28rpx; font-weight: 600; color: #1f2937; }
.item-calc-row { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6rpx; margin-top: 8rpx; }
.manual-tag { font-size: 22rpx; color: #6b7280; }
.unit-price { font-size: 28rpx; font-weight: 600; color: #1f2937; font-variant-numeric: tabular-nums; }
.unit-price.is-below { color: #dc2626; }
.calc-op { font-size: 26rpx; color: #4b5563; }
.line-amount { font-size: 30rpx; font-weight: 700; color: #dc2626; font-variant-numeric: tabular-nums; }
.item-sub-info { display: flex; flex-wrap: wrap; gap: 16rpx; margin-top: 6rpx; }
.item-spec { font-size: 22rpx; color: #9ca3af; }
.item-min-price { font-size: 22rpx; color: #9ca3af; font-variant-numeric: tabular-nums; }
.item-cost-price { font-size: 22rpx; color: #4b5563; font-variant-numeric: tabular-nums; }
.manual-cost-tag { color: #d97706; font-weight: 600; }
.below-min-tag { display: block; margin-top: 4rpx; font-size: 20rpx; color: #dc2626; font-weight: 500; }
.edit-price { flex: none; font-size: 22rpx; color: $uni-color-primary; background: rgba(37, 99, 235, 0.08); padding: 4rpx 16rpx; border-radius: 8rpx; }
.total-row { display: flex; justify-content: space-between; align-items: baseline; padding-top: 16rpx; border-top: 2rpx solid #f3f4f6; margin-top: 16rpx; }
.total-label { font-size: 26rpx; color: #6b7280; }
.total-amount { font-size: 36rpx; font-weight: 600; color: #dc2626; font-variant-numeric: tabular-nums; }
.form-item { margin-bottom: 24rpx; }
.form-label { display: block; font-size: 26rpx; color: #6b7280; margin-bottom: 12rpx; }
.mode-tabs { display: flex; gap: 12rpx; flex-wrap: wrap; }
.mode-tab { flex: 1; min-width: 180rpx; text-align: center; padding: 18rpx 8rpx; background: #f9fafb; border-radius: 12rpx; border: 2rpx solid transparent; }
.mode-tab.active { background: rgba(37, 99, 235, 0.05); border-color: $uni-color-primary; }
.mode-label { font-size: 24rpx; color: #4b5563; }
.mode-hint { display: block; margin-top: 12rpx; font-size: 22rpx; color: #9ca3af; }
.form-input { width: 100%; height: 80rpx; border: 2rpx solid #e5e7eb; border-radius: 12rpx; padding: 0 24rpx; font-size: 28rpx; box-sizing: border-box; }
.form-textarea { width: 100%; height: 120rpx; border: 2rpx solid #e5e7eb; border-radius: 12rpx; padding: 16rpx 24rpx; font-size: 26rpx; box-sizing: border-box; }
.bottom-bar { position: fixed; left: 0; right: 0; bottom: 0; display: flex; align-items: center; background: #fff; padding: 16rpx 24rpx; box-shadow: 0 -4rpx 16rpx rgba(0, 0, 0, 0.05); }
.amount-wrap { flex: 1; }
.amount-label { font-size: 22rpx; color: #9ca3af; }
.amount { display: block; font-size: 36rpx; font-weight: 600; color: #dc2626; font-variant-numeric: tabular-nums; }
.submit-btn { width: 220rpx; height: 80rpx; line-height: 80rpx; font-size: 28rpx; }
.bottom-ops { display: flex; align-items: center; gap: 12rpx; flex: none; }
.hold-btn {
  width: 120rpx;
  height: 80rpx;
  line-height: 76rpx;
  font-size: 26rpx;
  font-weight: 600;
  color: $uni-color-primary;
  background: #fff;
  border: 2rpx solid $uni-color-primary;
  border-radius: 40rpx;
  padding: 0;
  box-sizing: border-box;
}
.modal-mask { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.4); display: flex; align-items: center; justify-content: center; z-index: 200; }
.modal { width: 620rpx; background: #fff; border-radius: 20rpx; padding: 32rpx; }
.modal-title { display: block; font-size: 32rpx; font-weight: 600; color: #1f2937; margin-bottom: 8rpx; }
.modal-sub { display: block; font-size: 24rpx; color: #9ca3af; margin-bottom: 20rpx; }
.modal-input { width: 100%; height: 88rpx; border: 2rpx solid #e5e7eb; border-radius: 12rpx; padding: 0 24rpx; font-size: 36rpx; font-weight: 600; box-sizing: border-box; }
.modal-tip { display: block; font-size: 22rpx; color: #9ca3af; margin: 12rpx 0 16rpx; }
.modal-warn { margin-top: 0; margin-bottom: 20rpx; text-align: left; }
.modal-actions { display: flex; gap: 16rpx; }
.modal-btn { flex: 1; height: 80rpx; line-height: 80rpx; font-size: 28rpx; }
.coupon-pick-row { align-items: center; }
.coupon-val { font-size: 26rpx; font-weight: 600; color: #dc2626; }
.coupon-hint { font-size: 26rpx; color: #2563eb; }
.cp-opt { display: flex; align-items: center; justify-content: space-between; padding: 20rpx; border: 2rpx solid #e5e7eb; border-radius: 12rpx; margin-bottom: 12rpx; }
.cp-opt.active { border-color: #dc2626; background: #fef2f2; }
.cp-opt.disabled { opacity: 0.5; }
.cp-opt-l { flex: 1; min-width: 0; }
.cp-opt-name { display: block; font-size: 28rpx; font-weight: 600; color: #1f2937; }
.cp-opt-sub { display: block; font-size: 22rpx; color: #6b7280; margin-top: 4rpx; }
.cp-opt-err { display: block; font-size: 22rpx; color: #dc2626; margin-top: 4rpx; }
.cp-opt-mark { font-size: 32rpx; font-weight: 700; color: #dc2626; margin-left: 16rpx; }
</style>
