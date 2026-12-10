// 销售单模板加载：从后端读取店铺信息与自定义模板并归一化。
// 单独拆出此模块，避免 App 端 renderjs 通过 @/api 间接引用 import.meta.env。
import { systemApi } from '@/api'
import {
  createDefaultSalesNoteTemplate,
  normalizeSalesNoteTemplate,
  type SalesNoteShopInfo,
  type SalesNoteTemplate,
} from '@/utils/salesNoteTemplate'

let cachedTemplate: SalesNoteTemplate | null = null
let cachedShop: SalesNoteShopInfo = {}

const parseRawTemplate = (value: unknown): unknown => {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value)
    } catch {
      return null
    }
  }
  return value ?? null
}

export function getCachedShopInfo(): SalesNoteShopInfo {
  return cachedShop
}

export async function loadSalesNoteTemplate(force = false): Promise<SalesNoteTemplate> {
  if (cachedTemplate && !force) return cachedTemplate
  try {
    const res = await systemApi.salesNoteTemplate()
    cachedShop = {
      name: res.shop_name,
      phone: res.shop_phone,
      address: res.shop_address,
    }
    const raw = parseRawTemplate(res.template)
    cachedTemplate = normalizeSalesNoteTemplate(raw, cachedShop)
    return cachedTemplate
  } catch {
    return createDefaultSalesNoteTemplate(cachedShop)
  }
}
