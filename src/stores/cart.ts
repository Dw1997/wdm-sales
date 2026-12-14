// src/stores/cart.ts - 代客下单购物车：只存 SKU 与数量，价格全部来自后端报价（可手改价）。
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { priceApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import type { CatalogProductCard, QuoteItem, Sku } from '@/types'

export interface CartItem {
  sku: Sku
  spuId: number
  spuName: string
  spec: string
  unit: string
  baseQty: number
  baseUnit: string
  price: number
  quotePrice: number
  minPrice: number
  costPrice?: number
  quoteCostPrice?: number
  manualCost?: boolean
  quantity: number
  amount: number
  manual?: boolean
}

export interface HeldOrder {
  id: string
  heldAt: number
  customerId: number
  customerName: string
  source: 'route_call' | 'phone_in'
  routeTripId: number | null
  items: CartItem[]
  totalCount: number
  estimatedAmount: number
}

const HELD_ORDERS_KEY_PREFIX = 'wdm_sales_held_orders_'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000
}

function parseCost(raw: string | number | null | undefined): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined
  const num = Number(raw)
  return Number.isFinite(num) ? round4(num) : undefined
}

export const useCartStore = defineStore('cart', () => {
  const auth = useAuthStore()
  const customerId = ref<number | null>(null)
  const customerName = ref('')
  const items = ref<CartItem[]>([])
  const source = ref<'route_call' | 'phone_in'>('phone_in')
  const routeTripId = ref<number | null>(null)
  const heldOrders = ref<HeldOrder[]>([])
  let loadedStorageKey = ''

  const totalAmount = computed(() => round2(items.value.reduce((s, it) => s + it.amount, 0)))
  const totalCount = computed(() => round2(items.value.reduce((s, it) => s + it.quantity, 0)))
  const isEmpty = computed(() => items.value.length === 0)
  const heldCount = computed(() => heldOrders.value.length)
  const hasBelowMin = computed(() =>
    items.value.some((it) => Boolean(it.manual) && it.price < it.minPrice),
  )

  function getHeldStorageKey(): string {
    return `${HELD_ORDERS_KEY_PREFIX}${auth.user?.id ?? 'default'}`
  }

  function loadHeldOrders(force = false) {
    const key = getHeldStorageKey()
    if (!force && loadedStorageKey === key) return
    loadedStorageKey = key
    try {
      const raw = uni.getStorageSync(key)
      if (!raw) {
        heldOrders.value = []
        return
      }
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
      heldOrders.value = Array.isArray(parsed) ? parsed : []
    } catch {
      heldOrders.value = []
    }
  }

  function persistHeldOrders() {
    const key = getHeldStorageKey()
    loadedStorageKey = key
    try {
      uni.setStorageSync(key, JSON.stringify(heldOrders.value))
    } catch {
      /* 存储受限时忽略 */
    }
  }

  function isBelowMin(item: CartItem): boolean {
    return Boolean(item.manual) && item.price < item.minPrice
  }

  function skuQty(skuId: number): number {
    return items.value.find((it) => it.sku.id === skuId)?.quantity ?? 0
  }

  function skuItem(skuId: number): CartItem | undefined {
    return items.value.find((it) => it.sku.id === skuId)
  }

  function spuQty(spuId: number): number {
    return round2(
      items.value
        .filter((it) => it.spuId === spuId)
        .reduce((sum, it) => sum + it.quantity, 0),
    )
  }

  function setCustomer(id: number, name: string) {
    const changed = customerId.value !== id
    customerId.value = id
    customerName.value = name
    if (changed && items.value.length) void refreshPrices()
  }

  function setSource(next: 'route_call' | 'phone_in', tripId?: number | null) {
    source.value = next
    routeTripId.value = tripId ?? null
  }

  async function refreshPrices() {
    if (!customerId.value || !items.value.length) return
    const res = await priceApi.quote(
      customerId.value,
      items.value.map((it) => it.sku.id),
    )
    const bySku = new Map(res.items.map((q) => [q.sku_id, q]))
    items.value.forEach((it) => {
      const q = bySku.get(it.sku.id)
      if (!q) return
      it.quotePrice = Number(q.unit_price)
      it.price = Number(q.unit_price)
      it.minPrice = Number(q.min_price ?? q.unit_price)
      const qCost = parseCost(q.cost_price)
      if (qCost !== undefined) {
        it.quoteCostPrice = qCost
        if (!it.manualCost) it.costPrice = qCost
      }
      it.manual = false
      it.amount = round2(it.price * it.quantity)
    })
  }

  /** 管理员补拉缺失的参考成本价（不覆盖已手改售价或手改成本）。 */
  async function ensureCostPrices() {
    if (!auth.isAdmin || !customerId.value || !items.value.length) return
    const missingIds = items.value
      .filter((it) => it.quoteCostPrice === undefined)
      .map((it) => it.sku.id)
    if (!missingIds.length) return
    try {
      const res = await priceApi.quote(customerId.value, missingIds)
      const bySku = new Map(res.items.map((q) => [q.sku_id, q]))
      items.value.forEach((it) => {
        const q = bySku.get(it.sku.id)
        if (!q) return
        const qCost = parseCost(q.cost_price)
        if (qCost !== undefined) {
          it.quoteCostPrice = qCost
          if (!it.manualCost) it.costPrice = qCost
        }
      })
    } catch {
      /* 静默降级，不阻塞下单 */
    }
  }

  function addFromQuote(sku: Sku, quote: QuoteItem, quantity = 1, overridePrice?: number | null) {
    if (!customerId.value) {
      uni.showToast({ title: '请先选择客户', icon: 'none' })
      return
    }
    const manual = overridePrice !== undefined && overridePrice !== null
    const finalPrice = manual ? round2(overridePrice) : Number(quote.unit_price)
    const existing = items.value.find((it) => it.sku.id === sku.id)
    if (existing) {
      existing.quantity = round2(existing.quantity + quantity)
      if (manual) {
        existing.price = finalPrice
        existing.manual = true
      }
      existing.amount = round2(existing.price * existing.quantity)
      return
    }
    items.value.push({
      sku,
      spuId: sku.spu_id,
      spuName: quote.spu_name,
      spec: quote.sku_spec,
      unit: quote.unit,
      baseQty: Number(quote.base_qty),
      baseUnit: sku.base_unit || '',
      price: finalPrice,
      quotePrice: Number(quote.unit_price),
      minPrice: Number(quote.min_price ?? quote.unit_price),
      costPrice: parseCost(quote.cost_price),
      quoteCostPrice: parseCost(quote.cost_price),
      quantity: round2(quantity),
      amount: round2(finalPrice * quantity),
      manual,
    })
  }

  /** 分类列表 / 选规格抽屉步进器直接设置某个 SKU 的数量（<= 0 时移除）。 */
  function setSkuQuantityFromQuote(
    sku: Sku,
    quote: QuoteItem,
    quantity: number,
    overridePrice?: number | null,
  ) {
    if (!customerId.value) {
      uni.showToast({ title: '请先选择客户', icon: 'none' })
      return
    }
    const next = round2(quantity)
    const idx = items.value.findIndex((it) => it.sku.id === sku.id)
    if (next <= 0) {
      if (idx >= 0) items.value.splice(idx, 1)
      return
    }
    const hasOverride = overridePrice !== undefined && overridePrice !== null
    if (idx >= 0) {
      const it = items.value[idx]
      it.quantity = next
      if (hasOverride) {
        it.price = round2(overridePrice)
        it.manual = true
      }
      it.amount = round2(it.price * next)
      return
    }
    const quotePrice = Number(quote.unit_price)
    const price = hasOverride ? round2(overridePrice) : quotePrice
    items.value.push({
      sku,
      spuId: sku.spu_id,
      spuName: quote.spu_name,
      spec: quote.sku_spec,
      unit: quote.unit,
      baseQty: Number(quote.base_qty),
      baseUnit: sku.base_unit || '',
      price,
      quotePrice,
      minPrice: Number(quote.min_price ?? quote.unit_price),
      costPrice: parseCost(quote.cost_price),
      quoteCostPrice: parseCost(quote.cost_price),
      quantity: next,
      amount: round2(price * next),
      manual: hasOverride,
    })
  }

  /** 分类列表单规格卡片步进器直接设置数量（使用目录接口返回的默认 SKU 报价）。 */
  function setSkuQuantityFromCatalog(
    card: CatalogProductCard,
    quantity: number,
    overridePrice?: number | null,
  ) {
    if (!customerId.value) {
      uni.showToast({ title: '请先选择客户', icon: 'none' })
      return
    }
    const next = round2(quantity)
    const idx = items.value.findIndex((it) => it.sku.id === card.default_sku_id)
    if (next <= 0) {
      if (idx >= 0) items.value.splice(idx, 1)
      return
    }
    if (card.default_sku_price === null || card.default_sku_price === undefined) {
      uni.showToast({ title: '暂未取到客户价', icon: 'none' })
      return
    }
    const hasOverride = overridePrice !== undefined && overridePrice !== null
    if (idx >= 0) {
      const it = items.value[idx]
      it.quantity = next
      if (hasOverride) {
        it.price = round2(overridePrice)
        it.manual = true
      }
      it.amount = round2(it.price * next)
      return
    }
    const quotePrice = Number(card.default_sku_price)
    const price = hasOverride ? round2(overridePrice) : quotePrice
    const minPrice = Number(card.default_sku_min_price ?? card.default_sku_price)
    const sku: Sku = {
      id: card.default_sku_id,
      spu_id: card.spu_id,
      specs: { 规格: card.default_sku_unit },
      base_qty: card.default_sku_base_qty,
      allow_decimal: card.default_sku_allow_decimal,
      is_enabled: true,
      is_miniprogram: false,
      spu_name: card.name,
      base_unit: card.base_unit,
    }
    items.value.push({
      sku,
      spuId: card.spu_id,
      spuName: card.name,
      spec: card.default_sku_spec,
      unit: card.default_sku_unit,
      baseQty: Number(card.default_sku_base_qty),
      baseUnit: card.base_unit,
      price,
      quotePrice,
      minPrice,
      quantity: next,
      amount: round2(price * next),
      manual: hasOverride,
    })
  }

  function updateQuantity(item: CartItem, qty: number) {
    item.quantity = Math.max(item.sku.allow_decimal ? 0.1 : 1, round2(qty))
    item.amount = round2(item.price * item.quantity)
  }

  function updatePrice(item: CartItem, price: number) {
    item.price = round2(price)
    item.manual = true
    item.amount = round2(item.price * item.quantity)
  }

  function resetPrice(item: CartItem) {
    item.price = item.quotePrice
    item.manual = false
    item.amount = round2(item.price * item.quantity)
  }

  function updateCostPrice(item: CartItem, cost: number) {
    item.costPrice = round4(cost)
    item.manualCost = true
  }

  function resetCostPrice(item: CartItem) {
    item.costPrice = item.quoteCostPrice
    item.manualCost = false
  }

  function removeItem(item: CartItem) {
    const idx = items.value.indexOf(item)
    if (idx >= 0) items.value.splice(idx, 1)
  }

  function clearItems() {
    items.value = []
  }

  function clear() {
    items.value = []
    customerId.value = null
    customerName.value = ''
    source.value = 'phone_in'
    routeTripId.value = null
  }

  /** 挂起当前未提交订单到本机存储，并清空当前购物车以便继续录下一单。 */
  function holdCurrentOrder(): HeldOrder | null {
    if (!customerId.value || !items.value.length) return null
    loadHeldOrders()
    const snapshot: HeldOrder = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      heldAt: Date.now(),
      customerId: customerId.value,
      customerName: customerName.value,
      source: source.value,
      routeTripId: routeTripId.value,
      items: JSON.parse(JSON.stringify(items.value)),
      totalCount: totalCount.value,
      estimatedAmount: totalAmount.value,
    }
    heldOrders.value = [snapshot, ...heldOrders.value]
    persistHeldOrders()
    clear()
    return snapshot
  }

  /** 恢复指定挂起单到当前购物车，并重新向服务端报价（保留手改价，刷新最低售价）。 */
  async function restoreHeldOrder(id: string): Promise<boolean> {
    loadHeldOrders()
    const idx = heldOrders.value.findIndex((o) => o.id === id)
    if (idx < 0) return false
    const target = heldOrders.value[idx]
    heldOrders.value.splice(idx, 1)
    persistHeldOrders()

    customerId.value = target.customerId
    customerName.value = target.customerName
    source.value = target.source
    routeTripId.value = target.routeTripId
    items.value = JSON.parse(JSON.stringify(target.items))

    if (customerId.value && items.value.length) {
      try {
        const res = await priceApi.quote(
          customerId.value,
          items.value.map((it) => it.sku.id),
        )
        const bySku = new Map(res.items.map((q) => [q.sku_id, q]))
        items.value.forEach((it) => {
          const q = bySku.get(it.sku.id)
          if (!q) return
          it.quotePrice = Number(q.unit_price)
          it.minPrice = Number(q.min_price ?? q.unit_price)
          const qCost = parseCost(q.cost_price)
          if (qCost !== undefined) {
            it.quoteCostPrice = qCost
            if (!it.manualCost) it.costPrice = qCost
          }
          if (!it.manual) {
            it.price = it.quotePrice
          }
          it.amount = round2(it.price * it.quantity)
        })
      } catch {
        /* 网络异常时保留挂起时价格，待后续刷新 */
      }
    }
    return true
  }

  function removeHeldOrder(id: string) {
    loadHeldOrders()
    const idx = heldOrders.value.findIndex((o) => o.id === id)
    if (idx >= 0) {
      heldOrders.value.splice(idx, 1)
      persistHeldOrders()
    }
  }

  return {
    customerId,
    customerName,
    items,
    source,
    routeTripId,
    heldOrders,
    heldCount,
    totalAmount,
    totalCount,
    isEmpty,
    hasBelowMin,
    isBelowMin,
    skuQty,
    skuItem,
    spuQty,
    setCustomer,
    setSource,
    refreshPrices,
    ensureCostPrices,
    addFromQuote,
    setSkuQuantityFromQuote,
    setSkuQuantityFromCatalog,
    updateQuantity,
    updatePrice,
    resetPrice,
    updateCostPrice,
    resetCostPrice,
    removeItem,
    clearItems,
    clear,
    loadHeldOrders,
    holdCurrentOrder,
    restoreHeldOrder,
    removeHeldOrder,
  }
})
