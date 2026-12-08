// 自由画布销售单模板：图层数据模型、默认值与旧配置归一化。
// 模板只描述客户可见版式，严禁包含任何成本价、供应商或利润字段。
// 纯 TypeScript，无 DOM 依赖，H5 / 小程序 / App 三端共用。
import { systemApi } from '@/api'

export type SalesPaperPreset = 'half_241x140' | 'full_241x280' | 'a4' | 'custom'
export type SalesColumnKey = 'index' | 'name' | 'spec' | 'unit' | 'qty' | 'price' | 'amount'
export type SalesTextAlign = 'left' | 'center' | 'right'

export interface SalesNoteColumnConfig {
  key: SalesColumnKey
  label: string
  visible: boolean
  widthWeight: number
  align: SalesTextAlign
}

export interface SalesNoteHeaderFields {
  customer: boolean
  phone: boolean
  date: boolean
  orderNo: boolean
  deliveryMode: boolean
  salesName: boolean
  deliveredAt: boolean
}

export interface SalesElementBase {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
  visible: boolean
}

export interface TitleElement extends SalesElementBase {
  type: 'title'
  text: string
  subtitle: string
  fontSize: number
  bold: boolean
  align: SalesTextAlign
  color: string
  showPageNo: boolean
}

export interface MetaElement extends SalesElementBase {
  type: 'meta'
  fields: SalesNoteHeaderFields
  columns: 0 | 2 | 3 | 4
  fontSize: number
  lineHeight: number
  color: string
}

export interface TableElement extends SalesElementBase {
  type: 'table'
  borderStyle: 'grid' | 'minimal'
  fontSize: number
  rowHeight: number
  minRows: number
  showUpperTotal: boolean
  totalLabel: string
  columns: SalesNoteColumnConfig[]
}

export interface SettlementElement extends SalesElementBase {
  type: 'settlement'
  fontSize: number
  align: SalesTextAlign
  color: string
}

export interface TextElement extends SalesElementBase {
  type: 'text'
  content: string
  fontSize: number
  bold: boolean
  align: SalesTextAlign
  color: string
  lineHeight: number
  hideIfEmptyVar?: boolean
}

export interface ImageElement extends SalesElementBase {
  type: 'image'
  src: string
  caption: string
  captionSize: number
  keepAspect: boolean
}

export type SalesNoteElement =
  | TitleElement
  | MetaElement
  | TableElement
  | SettlementElement
  | TextElement
  | ImageElement

export interface SalesNoteTemplate {
  version: 2
  paper: SalesPaperPreset
  widthMm: number
  heightMm: number
  elements: SalesNoteElement[]
}

export interface SalesNoteShopInfo {
  name?: string
  phone?: string
  address?: string
}

export const PX_PER_MM = 4

export const PAPER_SIZES: Record<Exclude<SalesPaperPreset, 'custom'>, { width: number; height: number }> = {
  half_241x140: { width: 241, height: 140 },
  full_241x280: { width: 241, height: 280 },
  a4: { width: 210, height: 297 },
}

const DEFAULT_COLUMNS: SalesNoteColumnConfig[] = [
  { key: 'index', label: '序号', visible: true, widthWeight: 54, align: 'center' },
  { key: 'name', label: '商品名称', visible: true, widthWeight: 290, align: 'left' },
  { key: 'spec', label: '规格', visible: true, widthWeight: 126, align: 'center' },
  { key: 'unit', label: '单位', visible: true, widthWeight: 74, align: 'center' },
  { key: 'qty', label: '数量', visible: true, widthWeight: 118, align: 'right' },
  { key: 'price', label: '单价', visible: true, widthWeight: 105, align: 'right' },
  { key: 'amount', label: '金额', visible: true, widthWeight: 125, align: 'right' },
]

const COLUMN_KEYS: SalesColumnKey[] = ['index', 'name', 'spec', 'unit', 'qty', 'price', 'amount']
const ALIGNS: SalesTextAlign[] = ['left', 'center', 'right']

const defaultHeaderFields = (): SalesNoteHeaderFields => ({
  customer: true,
  phone: true,
  date: true,
  orderNo: true,
  deliveryMode: true,
  salesName: true,
  deliveredAt: true,
})

const shopDefaultTitle = (shop?: SalesNoteShopInfo) => {
  const base = shop?.name?.trim() || '味都美副食'
  return base.endsWith('销售单') ? base : `${base}销售单`
}

export function createDefaultColumns(): SalesNoteColumnConfig[] {
  return DEFAULT_COLUMNS.map((c) => ({ ...c }))
}

export function createDefaultSalesNoteTemplate(shop?: SalesNoteShopInfo): SalesNoteTemplate {
  const infoLines: string[] = []
  if (shop?.address?.trim()) infoLines.push(`地址：${shop.address.trim()}`)
  if (shop?.phone?.trim()) infoLines.push(`电话：${shop.phone.trim()}`)

  const elements: SalesNoteElement[] = [
    {
      id: 'title',
      type: 'title',
      name: '单据标题',
      x: 36,
      y: 16,
      w: 892,
      h: 52,
      visible: true,
      text: shopDefaultTitle(shop),
      subtitle: '',
      fontSize: 34,
      bold: true,
      align: 'center',
      color: '#111111',
      showPageNo: true,
    },
    {
      id: 'meta',
      type: 'meta',
      name: '页眉信息',
      x: 36,
      y: 74,
      w: 892,
      h: 58,
      visible: true,
      fields: defaultHeaderFields(),
      columns: 3,
      fontSize: 17,
      lineHeight: 26,
      color: '#111111',
    },
    {
      id: 'table',
      type: 'table',
      name: '商品明细表',
      x: 36,
      y: 138,
      w: 892,
      h: 224,
      visible: true,
      borderStyle: 'grid',
      fontSize: 16,
      rowHeight: 34,
      minRows: 4,
      showUpperTotal: true,
      totalLabel: '总计金额',
      columns: createDefaultColumns(),
    },
    {
      id: 'settlement',
      type: 'settlement',
      name: '结算明细',
      x: 36,
      y: 374,
      w: 892,
      h: 32,
      visible: true,
      fontSize: 16,
      align: 'left',
      color: '#111111',
    },
    {
      id: 'shop-footer',
      type: 'text',
      name: '店铺信息 / 收款说明',
      x: 36,
      y: 412,
      w: 892,
      h: 56,
      visible: infoLines.length > 0,
      content: infoLines.join('\n') || '地址：请填写店铺地址　电话：请填写联系电话\n微信号 / 收款账号：可在此自由编辑',
      fontSize: 16,
      bold: false,
      align: 'left',
      color: '#111111',
      lineHeight: 26,
    },
    {
      id: 'order-remark',
      type: 'text',
      name: '订单备注',
      x: 36,
      y: 472,
      w: 892,
      h: 30,
      visible: true,
      content: '备注：{{备注}}',
      fontSize: 15,
      bold: false,
      align: 'left',
      color: '#333333',
      lineHeight: 24,
      hideIfEmptyVar: true,
    },
    {
      id: 'signature',
      type: 'text',
      name: '签收与支付栏',
      x: 36,
      y: 512,
      w: 892,
      h: 32,
      visible: true,
      content: '客户签收：________________　　支付方式：扫码________　现金________　转账________',
      fontSize: 16,
      bold: false,
      align: 'left',
      color: '#111111',
      lineHeight: 26,
    },
  ]

  return {
    version: 2,
    paper: 'half_241x140',
    widthMm: PAPER_SIZES.half_241x140.width,
    heightMm: PAPER_SIZES.half_241x140.height,
    elements,
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const asBool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const asStr = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)
const asNum = (v: unknown, fallback: number, min = -Infinity, max = Infinity) => {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}
const asAlign = (v: unknown, fallback: SalesTextAlign): SalesTextAlign =>
  ALIGNS.includes(v as SalesTextAlign) ? (v as SalesTextAlign) : fallback

function normalizeColumns(raw: unknown): SalesNoteColumnConfig[] {
  if (!Array.isArray(raw)) return createDefaultColumns()
  const byKey = new Map(DEFAULT_COLUMNS.map((c) => [c.key, c]))
  const seen = new Set<SalesColumnKey>()
  const result: SalesNoteColumnConfig[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const key = item.key as SalesColumnKey
    if (!COLUMN_KEYS.includes(key) || seen.has(key)) continue
    const base = byKey.get(key)!
    seen.add(key)
    result.push({
      key,
      label: asStr(item.label, base.label),
      visible: asBool(item.visible, base.visible),
      widthWeight: asNum(item.widthWeight, base.widthWeight, 20, 600),
      align: asAlign(item.align, base.align),
    })
  }
  for (const base of DEFAULT_COLUMNS) {
    if (!seen.has(base.key)) result.push({ ...base })
  }
  return result
}

function normalizeElement(raw: unknown): SalesNoteElement | null {
  if (!isRecord(raw) || typeof raw.type !== 'string') return null
  const base: SalesElementBase = {
    id: asStr(raw.id, `el_${Math.random().toString(36).slice(2, 8)}`),
    name: asStr(raw.name, '图层'),
    x: Math.round(asNum(raw.x, 36, 0, 2000)),
    y: Math.round(asNum(raw.y, 36, 0, 3000)),
    w: Math.round(asNum(raw.w, 240, 24, 2000)),
    h: Math.round(asNum(raw.h, 40, 20, 3000)),
    visible: asBool(raw.visible, true),
  }
  switch (raw.type) {
    case 'title':
      return {
        ...base,
        type: 'title',
        text: asStr(raw.text, '销售单'),
        subtitle: asStr(raw.subtitle, ''),
        fontSize: asNum(raw.fontSize, 34, 14, 64),
        bold: asBool(raw.bold, true),
        align: asAlign(raw.align, 'center'),
        color: asStr(raw.color, '#111111'),
        showPageNo: asBool(raw.showPageNo, true),
      }
    case 'meta': {
      const f = isRecord(raw.fields) ? raw.fields : {}
      const def = defaultHeaderFields()
      const rawCols = Number(raw.columns)
      const columns: 0 | 2 | 3 | 4 =
        rawCols === 0 || rawCols === 2 || rawCols === 3 || rawCols === 4 ? rawCols : 3
      return {
        ...base,
        type: 'meta',
        fields: {
          customer: asBool(f.customer, def.customer),
          phone: asBool(f.phone, def.phone),
          date: asBool(f.date, def.date),
          orderNo: asBool(f.orderNo, def.orderNo),
          deliveryMode: asBool(f.deliveryMode, def.deliveryMode),
          salesName: asBool(f.salesName, def.salesName),
          deliveredAt: asBool(f.deliveredAt, def.deliveredAt),
        },
        columns,
        fontSize: asNum(raw.fontSize, 17, 11, 32),
        lineHeight: asNum(raw.lineHeight, 26, 16, 48),
        color: asStr(raw.color, '#111111'),
      }
    }
    case 'table':
      return {
        ...base,
        type: 'table',
        borderStyle: raw.borderStyle === 'minimal' ? 'minimal' : 'grid',
        fontSize: asNum(raw.fontSize, 16, 11, 28),
        rowHeight: asNum(raw.rowHeight, 34, 22, 60),
        minRows: Math.round(asNum(raw.minRows, 4, 0, 30)),
        showUpperTotal: asBool(raw.showUpperTotal, true),
        totalLabel: asStr(raw.totalLabel, '总计金额'),
        columns: normalizeColumns(raw.columns),
      }
    case 'settlement':
      return {
        ...base,
        type: 'settlement',
        fontSize: asNum(raw.fontSize, 16, 11, 28),
        align: asAlign(raw.align, 'left'),
        color: asStr(raw.color, '#111111'),
      }
    case 'text':
      return {
        ...base,
        type: 'text',
        content: asStr(raw.content, ''),
        fontSize: asNum(raw.fontSize, 16, 10, 48),
        bold: asBool(raw.bold, false),
        align: asAlign(raw.align, 'left'),
        color: asStr(raw.color, '#111111'),
        lineHeight: asNum(raw.lineHeight, 24, 14, 60),
        hideIfEmptyVar: asBool(raw.hideIfEmptyVar, false),
      }
    case 'image':
      return {
        ...base,
        type: 'image',
        src: asStr(raw.src, ''),
        caption: asStr(raw.caption, ''),
        captionSize: asNum(raw.captionSize, 13, 10, 24),
        keepAspect: asBool(raw.keepAspect, true),
      }
    default:
      return null
  }
}

export function normalizeSalesNoteTemplate(raw: unknown, shop?: SalesNoteShopInfo): SalesNoteTemplate {
  const base = createDefaultSalesNoteTemplate(shop)
  if (!isRecord(raw)) return base

  const paper: SalesPaperPreset =
    raw.paper === 'half_241x140' || raw.paper === 'full_241x280' || raw.paper === 'a4' || raw.paper === 'custom'
      ? raw.paper
      : base.paper
  const presetSize = paper === 'custom' ? null : PAPER_SIZES[paper]
  const widthMm = presetSize ? presetSize.width : Math.round(asNum(raw.widthMm, base.widthMm, 120, 320))
  const heightMm = presetSize ? presetSize.height : Math.round(asNum(raw.heightMm, base.heightMm, 80, 420))

  // 已有 v2 图层数组
  if (Array.isArray(raw.elements) && raw.elements.length > 0) {
    const normalized = raw.elements.map(normalizeElement).filter((e): e is SalesNoteElement => e !== null)
    if (normalized.length > 0) {
      return { version: 2, paper, widthMm, heightMm, elements: normalized }
    }
  }

  // 自动将旧版 v1 平面配置转换为 v2 自由图层
  const migrated = createDefaultSalesNoteTemplate(shop)
  migrated.paper = paper
  migrated.widthMm = widthMm
  migrated.heightMm = heightMm
  for (const el of migrated.elements) {
    if (el.type === 'title') {
      el.text = asStr(raw.title, el.text)
      el.subtitle = asStr(raw.subtitle, el.subtitle)
      el.showPageNo = asBool(raw.showPageNo, el.showPageNo)
    } else if (el.type === 'meta' && isRecord(raw.headerFields)) {
      const f = raw.headerFields
      el.fields = {
        customer: asBool(f.customer, el.fields.customer),
        phone: asBool(f.phone, el.fields.phone),
        date: asBool(f.date, el.fields.date),
        orderNo: asBool(f.orderNo, el.fields.orderNo),
        deliveryMode: asBool(f.deliveryMode, el.fields.deliveryMode),
        salesName: asBool(f.salesName, el.fields.salesName),
        deliveredAt: asBool(f.deliveredAt, el.fields.deliveredAt),
      }
    } else if (el.type === 'table') {
      el.borderStyle = raw.borderStyle === 'minimal' ? 'minimal' : 'grid'
      el.columns = normalizeColumns(raw.columns)
      el.minRows = Math.round(asNum(raw.minRows, el.minRows, 0, 30))
      el.showUpperTotal = asBool(raw.showUpperTotal, el.showUpperTotal)
      el.totalLabel = asStr(raw.totalLabel, el.totalLabel)
    } else if (el.type === 'settlement') {
      el.visible = asBool(raw.showSettlement, el.visible)
    } else if (el.id === 'shop-footer' && el.type === 'text' && Array.isArray(raw.footerLines)) {
      const lines = raw.footerLines.filter((l): l is string => typeof l === 'string' && l.trim() !== '')
      if (lines.length) {
        el.content = lines.join('\n')
        el.visible = true
      }
    } else if (el.id === 'order-remark') {
      el.visible = asBool(raw.showOrderRemark, el.visible)
    } else if (el.id === 'signature' && el.type === 'text') {
      el.visible = asBool(raw.showSignature, el.visible)
      el.content = asStr(raw.signatureText, el.content)
    }
  }
  return migrated
}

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
