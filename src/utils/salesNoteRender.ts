// 自由画布销售单渲染：按 SalesNoteTemplate 的图层坐标绘制 2x 高清销售单。
// 只包含客户可见的金额与商品信息，严禁包含成本价、供应商、利润与提成。
import type { Order } from '@/types'
import { formatDate, formatQty } from '@/utils/format'
import {
  createDefaultColumns,
  PX_PER_MM,
  type ImageElement,
  type MetaElement,
  type SalesNoteColumnConfig,
  type SalesNoteShopInfo,
  type SalesNoteTemplate,
  type SettlementElement,
  type TableElement,
  type TextElement,
  type TitleElement,
} from '@/utils/salesNoteTemplate'

type OrderItem = Order['items'][number]
type Align = 'left' | 'center' | 'right'

const DELIVERY_LABELS: Record<string, string> = {
  route: '开车自送',
  freight: '发物流',
  local: '城区自送',
  pickup: '现场提货',
}

const FONT = '"PingFang SC", "Microsoft YaHei", sans-serif'
const SCALE = 2

const fmt2 = (v: number | string | null | undefined) => Number(v || 0).toFixed(2)
const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val))

// ---------- 金额大写 ----------
export function rmbUpper(value: string | number): string {
  const digits = '零壹贰叁肆伍陆柒捌玖'
  const units = ['', '拾', '佰', '仟']
  const groups = ['', '万', '亿']
  const [intPart, decPart] = Number(value ?? 0).toFixed(2).split('.')
  let rest = parseInt(intPart, 10)
  let text = ''
  let group = 0
  if (rest === 0) text = '零'
  while (rest > 0) {
    let chunk = rest % 10000
    let chunkText = ''
    let hasZero = false
    for (let pos = 0; pos < 4; pos += 1) {
      const digit = chunk % 10
      if (digit === 0) {
        if (chunkText && !hasZero) {
          chunkText = `零${chunkText}`
          hasZero = true
        }
      } else {
        chunkText = `${digits[digit]}${units[pos]}${chunkText}`
        hasZero = false
      }
      chunk = Math.floor(chunk / 10)
    }
    if (chunkText) text = `${chunkText}${groups[group]}${text}`
    rest = Math.floor(rest / 10000)
    group += 1
  }
  text = text.replace(/^零+/, '').replace(/零+$/, '') || '零'
  const jiao = Number(decPart[0])
  const fen = Number(decPart[1])
  let result = `${text}元`
  if (!jiao && !fen) return `${result}整`
  if (jiao) result += `${digits[jiao]}角`
  else if (fen) result += '零'
  if (fen) result += `${digits[fen]}分`
  return result
}

// ---------- 订单取值 ----------
function qtyText(item: OrderItem): string {
  const ordered = formatQty(item.quantity)
  const delivered = item.delivered_quantity
  if (delivered != null && delivered !== '' && formatQty(delivered) !== ordered) {
    return `${ordered}/${formatQty(delivered)}`
  }
  return ordered
}

function cellText(item: OrderItem, idx: number, col: SalesNoteColumnConfig): string {
  switch (col.key) {
    case 'index':
      return String(idx + 1)
    case 'name':
      return item.spu_name || '—'
    case 'spec':
      return item.sku_spec || '—'
    case 'unit':
      return item.unit || '—'
    case 'qty':
      return qtyText(item)
    case 'price':
      return formatQty(item.unit_price)
    case 'amount':
      return fmt2(item.amount)
    default:
      return ''
  }
}

interface OrderComputed {
  baseAmount: number
  coupon: number
  freightOffset: number
  freightLabel: string
  discount: number
  returned: number
  payableTotal: number
  vars: Record<string, string>
}

function computeOrderData(order: Order): OrderComputed {
  const baseAmount = order.delivered_amount != null ? Number(order.delivered_amount) : Number(order.total_amount)
  const coupon = Number(order.coupon_amount || 0)
  const freightCost = Number(order.freight_cost || 0)
  const freightOffset = order.freight_mode === 'deduct' && freightCost > 0 ? freightCost : 0
  let freightLabel = ''
  if (order.freight_mode === 'deduct') {
    freightLabel = freightCost > 0
      ? `运费抵扣（店家承担）：-¥${fmt2(freightCost)}`
      : '运费：店家承担（包邮·垫付抵扣）'
  } else if (order.freight_mode === 'store_paid') {
    freightLabel = '运费：店家承担（包邮）'
  }
  const discount = Number(order.discount_amount || 0)
  const returned = Number(order.returned_amount || 0) + Number(order.return_settled_amount || 0)
  const payableTotal = Math.max(0, baseAmount - coupon - freightOffset - discount - returned)
  const unpaid = Number(order.unpaid_amount || 0)
  return {
    baseAmount,
    coupon,
    freightOffset,
    freightLabel,
    discount,
    returned,
    payableTotal,
    vars: {
      '{{客户}}': order.customer_name || '',
      '{{客户电话}}': order.customer_phone || '',
      '{{单号}}': order.order_no || '',
      '{{日期}}': order.created_at ? order.created_at.slice(0, 10) : '',
      '{{送货方式}}': DELIVERY_LABELS[order.delivery_mode] || order.delivery_mode || '',
      '{{送达时间}}': order.delivered_at ? formatDate(order.delivered_at) : '',
      '{{业务员}}': order.sales_name || '店家',
      '{{备注}}': order.remark || '',
      '{{合计金额}}': fmt2(payableTotal),
      '{{合计大写}}': rmbUpper(payableTotal),
      '{{运费}}': freightLabel,
      '{{已收金额}}': fmt2(order.paid_amount),
      '{{剩余应收}}': unpaid > 0 ? fmt2(unpaid) : '已付清',
    },
  }
}

function resolveTextContent(el: TextElement, computed: OrderComputed): string | null {
  let out = el.content || ''
  if (el.hideIfEmptyVar) {
    // 引用了动态变量且所引变量全为空时隐藏整块（如无备注隐藏「备注：{{备注}}」）
    const tokens = Object.keys(computed.vars).filter((k) => out.includes(k))
    if (tokens.length > 0 && tokens.every((k) => !computed.vars[k].trim())) {
      return null
    }
  }
  for (const [k, v] of Object.entries(computed.vars)) {
    if (out.includes(k)) out = out.split(k).join(v)
  }
  return out
}

// ---------- 画布尺寸 ----------
interface CanvasMetrics {
  width: number
  height: number
  overflowY: number
  tableBottom: number
}

/** 逻辑画布尺寸：商品表超出预设高度时自动扩展总高，下方元素整体下移，避免重叠。 */
function computeCanvasMetrics(order: Order, tpl: SalesNoteTemplate): CanvasMetrics {
  const width = Math.round(clamp(tpl.widthMm || 241, 120, 320) * PX_PER_MM)
  const baseHeight = Math.round(clamp(tpl.heightMm || 140, 80, 420) * PX_PER_MM)

  const tableEl = tpl.elements.find((e): e is TableElement => e.type === 'table' && e.visible)
  const isStoreFreight = order.freight_mode === 'deduct' || order.freight_mode === 'store_paid'
  const hasCoupon = Number(order.coupon_amount || 0) > 0
  let overflowY = 0
  let tableBottom = 0
  if (tableEl) {
    const headH = Math.max(28, tableEl.rowHeight + 2)
    const totalH = Math.max(30, tableEl.rowHeight + 2)
    const rowCount = Math.max(order.items.length, tableEl.minRows || 0, 1)
    const summaryRows = isStoreFreight || hasCoupon
      ? 2 + (hasCoupon ? 1 : 0) + (isStoreFreight ? 1 : 0)
      : 1
    const actualTableH = headH + rowCount * tableEl.rowHeight + summaryRows * totalH
    overflowY = Math.max(0, actualTableH - tableEl.h)
    tableBottom = tableEl.y + tableEl.h
  }

  let maxBottom = baseHeight + overflowY
  for (const el of tpl.elements) {
    if (!el.visible) continue
    const shift = tableEl && el.id !== tableEl.id && el.y >= tableBottom - 4 ? overflowY : 0
    const bottom = el.y + shift + (el.type === 'table' ? el.h + overflowY : el.h) + 16
    if (bottom > maxBottom) maxBottom = bottom
  }
  return { width, height: Math.round(maxBottom), overflowY, tableBottom }
}

/** 销售单最终逻辑尺寸与高清倍率（绘制到 ctx 前用 scale 放大 2 倍）。 */
export function computeSalesNoteLayout(
  order: Order,
  template: SalesNoteTemplate,
): { width: number; height: number; scale: number } {
  const { width, height } = computeCanvasMetrics(order, template)
  return { width, height, scale: SCALE }
}

// ---------- Canvas 绘制 ----------
/**
 * 把销售单画到调用方提供的 Canvas 2D 上下文中。
 * 调用方需把画布后备尺寸设为 width*scale × height*scale，再直接传入未缩放的 ctx；
 * 本函数内部完成 scale 与白底填充。返回逻辑尺寸（非像素尺寸）。
 */
export function renderSalesNoteToContext(
  ctx: any,
  order: Order,
  template: SalesNoteTemplate,
  loadedImages: Map<string, any> = new Map(),
): { width: number; height: number } {
  const { width: W, height: H, overflowY, tableBottom } = computeCanvasMetrics(order, template)
  const computed = computeOrderData(order)

  ctx.save()
  ctx.scale(SCALE, SCALE)
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)

  const fit = (value: string, maxW: number, font: string) => {
    ctx.font = font
    let s = String(value)
    if (ctx.measureText(s).width <= maxW) return s
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1)
    return s + '…'
  }

  const drawText = (
    value: string,
    x: number,
    y: number,
    font: string,
    color = '#111111',
    align: Align = 'left',
  ) => {
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y)
  }

  const anchorX = (x: number, w: number, align: Align) => {
    if (align === 'center') return x + w / 2
    if (align === 'right') return x + w
    return x
  }

  const wrapParagraphs = (raw: string, maxW: number, font: string): string[] => {
    ctx.font = font
    const lines: string[] = []
    for (const para of raw.split('\n')) {
      if (!para) {
        lines.push('')
        continue
      }
      if (ctx.measureText(para).width <= maxW) {
        lines.push(para)
        continue
      }
      let buf = ''
      for (const ch of para) {
        if (buf && ctx.measureText(buf + ch).width > maxW) {
          lines.push(buf)
          buf = ch
        } else {
          buf += ch
        }
      }
      if (buf) lines.push(buf)
    }
    return lines
  }

  const wrapSegments = (segments: string[], maxW: number, font: string, sep = '　　'): string[] => {
    ctx.font = font
    const lines: string[] = []
    let cur = ''
    for (const seg of segments) {
      if (!seg) continue
      const candidate = cur ? `${cur}${sep}${seg}` : seg
      if (!cur || ctx.measureText(candidate).width <= maxW) {
        cur = candidate
      } else {
        lines.push(cur)
        cur = seg
      }
    }
    if (cur) lines.push(cur)
    return lines
  }

  const tableEl = template.elements.find((e): e is TableElement => e.type === 'table' && e.visible)

  const renderTitle = (el: TitleElement, y: number) => {
    const font = `${el.bold ? '700 ' : ''}${el.fontSize}px ${FONT}`
    const titleY = y + Math.round(el.fontSize * 0.92)
    drawText(fit(el.text || '销售单', el.w, font), anchorX(el.x, el.w, el.align), titleY, font, el.color, el.align)
    if (el.subtitle?.trim()) {
      const subSize = Math.max(12, Math.round(el.fontSize * 0.45))
      const subFont = `${subSize}px ${FONT}`
      drawText(
        fit(el.subtitle.trim(), el.w, subFont),
        anchorX(el.x, el.w, el.align),
        titleY + Math.round(subSize * 1.4),
        subFont,
        '#555555',
        el.align,
      )
    }
    if (el.showPageNo) {
      drawText('1 / 1', el.x + el.w, y + 18, `14px ${FONT}`, '#333333', 'right')
    }
  }

  const renderMeta = (el: MetaElement, y: number) => {
    const f = el.fields
    const segs: string[] = []
    if (f.customer) segs.push(`客户：${order.customer_name || '—'}`)
    if (f.date) segs.push(`日期：${order.created_at ? order.created_at.slice(0, 10) : '—'}`)
    if (f.orderNo) segs.push(`单据编号：${order.order_no}`)
    if (f.deliveryMode) segs.push(`送货方式：${DELIVERY_LABELS[order.delivery_mode] || order.delivery_mode || '—'}`)
    if (f.phone) segs.push(`客户电话：${order.customer_phone || '—'}`)
    if (f.salesName) segs.push(`业务员：${order.sales_name || '店家'}`)
    if (f.deliveredAt && order.delivered_at) segs.push(`送达时间：${formatDate(order.delivered_at)}`)
    const font = `${el.fontSize}px ${FONT}`
    if (el.columns && el.columns > 0) {
      const colCount = el.columns
      const colW = el.w / colCount
      segs.forEach((seg, idx) => {
        const colIdx = idx % colCount
        const rowIdx = Math.floor(idx / colCount)
        const cellX = el.x + colIdx * colW
        const cellY = y + el.fontSize + rowIdx * el.lineHeight
        drawText(fit(seg, Math.max(40, colW - 12), font), cellX, cellY, font, el.color, 'left')
      })
      return
    }
    const lines = wrapSegments(segs, el.w, font, '　　')
    lines.forEach((line, idx) => {
      drawText(line, el.x, y + el.fontSize + idx * el.lineHeight, font, el.color, 'left')
    })
  }

  const renderTable = (el: TableElement, y: number) => {
    const activeCols = el.columns.filter((c) => c.visible)
    const cols = activeCols.length > 0 ? activeCols : createDefaultColumns()
    const totalWeight = cols.reduce((sum, c) => sum + Math.max(10, Number(c.widthWeight) || 10), 0)
    const colWidths = cols.map((c) => Math.floor((el.w * Math.max(10, Number(c.widthWeight) || 10)) / totalWeight))
    colWidths[colWidths.length - 1] += el.w - colWidths.reduce((a, b) => a + b, 0)

    const colX = [el.x]
    colWidths.forEach((w) => colX.push(colX[colX.length - 1] + w))

    const isGrid = el.borderStyle === 'grid'
    const headH = Math.max(28, el.rowHeight + 2)
    const totalH = Math.max(30, el.rowHeight + 2)
    const rowCount = Math.max(order.items.length, el.minRows || 0, 1)
    const headFont = `600 ${el.fontSize}px ${FONT}`
    const bodyFont = `${el.fontSize}px ${FONT}`
    const totalValFont = `700 ${el.fontSize + 2}px ${FONT}`

    const drawGridRow = (ry: number, rh: number, widths: number[]) => {
      ctx.strokeStyle = '#111111'
      ctx.lineWidth = 1.2
      ctx.strokeRect(el.x, ry, el.w, rh)
      let cx = el.x
      for (let i = 0; i < widths.length - 1; i += 1) {
        cx += widths[i]
        ctx.beginPath()
        ctx.moveTo(cx, ry)
        ctx.lineTo(cx, ry + rh)
        ctx.stroke()
      }
    }
    const drawHLine = (ly: number, color = '#111111', lw = 1.1) => {
      ctx.strokeStyle = color
      ctx.lineWidth = lw
      ctx.beginPath()
      ctx.moveTo(el.x, ly)
      ctx.lineTo(el.x + el.w, ly)
      ctx.stroke()
    }

    // 表头
    if (isGrid) {
      drawGridRow(y, headH, colWidths)
    } else {
      ctx.fillStyle = '#f5f7fa'
      ctx.fillRect(el.x, y, el.w, headH)
      drawHLine(y, '#111111', 1.2)
      drawHLine(y + headH, '#111111', 1.2)
    }
    const headBase = y + headH / 2 + Math.round(el.fontSize * 0.36)
    cols.forEach((col, i) => {
      const lbl = fit(col.label, Math.max(12, colWidths[i] - 10), headFont)
      if (isGrid || col.align === 'center') {
        drawText(lbl, (colX[i] + colX[i + 1]) / 2, headBase, headFont, '#111111', 'center')
      } else if (col.align === 'right') {
        drawText(lbl, colX[i + 1] - 8, headBase, headFont, '#111111', 'right')
      } else {
        drawText(lbl, colX[i] + 8, headBase, headFont, '#111111', 'left')
      }
    })

    // 数据行
    for (let idx = 0; idx < rowCount; idx += 1) {
      const rowTop = y + headH + idx * el.rowHeight
      if (isGrid) {
        drawGridRow(rowTop, el.rowHeight, colWidths)
      } else {
        if (idx % 2 === 1) {
          ctx.fillStyle = '#fafbfc'
          ctx.fillRect(el.x, rowTop, el.w, el.rowHeight)
        }
        drawHLine(rowTop + el.rowHeight, '#d9dde3', 0.8)
      }
      const item = order.items[idx]
      if (!item) continue
      const baseline = rowTop + el.rowHeight / 2 + Math.round(el.fontSize * 0.36)
      cols.forEach((col, i) => {
        const val = fit(cellText(item, idx, col), Math.max(16, colWidths[i] - 14), bodyFont)
        if (col.align === 'right') {
          drawText(val, colX[i + 1] - 8, baseline, bodyFont, '#111111', 'right')
        } else if (col.align === 'center') {
          drawText(val, (colX[i] + colX[i + 1]) / 2, baseline, bodyFont, '#111111', 'center')
        } else {
          drawText(val, colX[i] + 8, baseline, bodyFont, '#111111', 'left')
        }
      })
    }

    // 汇总行：无包邮且无优惠券时仅 1 行；有包邮或优惠券时按需展开
    const isStoreFreight = order.freight_mode === 'deduct' || order.freight_mode === 'store_paid'
    const hasCoupon = computed.coupon > 0
    const useMultiSummary = isStoreFreight || hasCoupon
    const firstW = useMultiSummary
      ? Math.max(96, Math.min(116, Math.round(el.w * 0.12)))
      : Math.min(80, Math.max(50, colWidths[0] || 54))
    const lastW = Math.min(180, Math.max(105, colWidths[colWidths.length - 1] || 125))
    const labelW = Math.min(170, Math.max(96, Math.round(el.w * 0.16)))
    const midW = Math.max(80, el.w - firstW - labelW - lastW)
    const tWidths = [firstW, midW, labelW, lastW]
    const tX = [el.x]
    tWidths.forEach((w) => tX.push(tX[tX.length - 1] + w))

    const drawSummaryRow = (
      rowTop: number,
      leftLabel: string,
      midText: string,
      rightLabel: string,
      rightVal: string,
      boldVal = false,
      isLast = false,
    ) => {
      const base = rowTop + totalH / 2 + Math.round(el.fontSize * 0.36)
      if (isGrid) {
        drawGridRow(rowTop, totalH, tWidths)
      } else {
        drawHLine(rowTop, '#111111', rowTop === y + headH + rowCount * el.rowHeight ? 1.2 : 0.8)
        if (isLast) drawHLine(rowTop + totalH, '#111111', 1.2)
      }
      drawText(fit(leftLabel, firstW - 8, headFont), (tX[0] + tX[1]) / 2, base, headFont, '#111111', 'center')
      if (midText) {
        drawText(fit(midText, midW - 16, `${el.fontSize + 1}px ${FONT}`), tX[1] + 8, base, `${el.fontSize + 1}px ${FONT}`, '#111111', 'left')
      }
      drawText(fit(rightLabel, labelW - 10, headFont), (tX[2] + tX[3]) / 2, base, headFont, '#111111', 'center')
      drawText(rightVal, tX[4] - 8, base, boldVal ? totalValFont : bodyFont, '#111111', 'right')
    }

    const summaryStartTop = y + headH + rowCount * el.rowHeight
    if (!useMultiSummary) {
      drawSummaryRow(
        summaryStartTop,
        '合计',
        el.showUpperTotal ? rmbUpper(computed.payableTotal) : '',
        el.totalLabel || '总计金额',
        fmt2(computed.payableTotal),
        true,
        true,
      )
    } else {
      let curTop = summaryStartTop
      // 第 1 行：货物总计
      drawSummaryRow(
        curTop,
        '货物总计',
        el.showUpperTotal ? rmbUpper(computed.baseAmount) : '',
        '货物金额',
        fmt2(computed.baseAmount),
        false,
        false,
      )
      curTop += totalH

      // 优惠券行（有使用优惠券时显示）
      if (hasCoupon) {
        const couponDesc = order.coupon_name ? `使用优惠券：${order.coupon_name}` : '使用优惠券抵扣'
        drawSummaryRow(
          curTop,
          '优惠券',
          couponDesc,
          '优惠抵扣',
          `-${fmt2(computed.coupon)}`,
          false,
          false,
        )
        curTop += totalH
      }

      // 运费总计行（店家承担运费时显示）
      if (isStoreFreight) {
        const freightDesc = order.freight_mode === 'deduct'
          ? (computed.freightOffset > 0 ? '店家包邮（客户垫付物流，货款抵扣）' : '店家包邮（客户垫付物流）')
          : '店家包邮（本店已付物流运费）'
        const freightVal = computed.freightOffset > 0 ? `-${fmt2(computed.freightOffset)}` : '包邮'
        drawSummaryRow(
          curTop,
          '运费总计',
          freightDesc,
          computed.freightOffset > 0 ? '运费抵扣' : '运费',
          freightVal,
          false,
          false,
        )
        curTop += totalH
      }

      // 末行：应付总计
      const payableMid = el.showUpperTotal ? rmbUpper(computed.payableTotal) : ''
      drawSummaryRow(
        curTop,
        '应付总计',
        payableMid,
        el.totalLabel || '应付总计',
        fmt2(computed.payableTotal),
        true,
        true,
      )
    }
  }

  const renderSettlement = (el: SettlementElement, y: number) => {
    const segs: string[] = [`${order.delivered_amount != null ? '实送金额' : '订单金额'}：¥${fmt2(computed.baseAmount)}`]
    if (computed.coupon > 0) segs.push(`优惠券抵扣：-¥${fmt2(computed.coupon)}`)
    if (computed.freightLabel) segs.push(computed.freightLabel)
    if (computed.discount > 0) segs.push(`抹零：-¥${fmt2(computed.discount)}`)
    if (computed.returned > 0) segs.push(`退货冲抵：-¥${fmt2(computed.returned)}`)
    segs.push(`已收：¥${fmt2(order.paid_amount)}`)
    segs.push(Number(order.unpaid_amount || 0) > 0 ? `剩余应收：¥${fmt2(order.unpaid_amount)}` : '已付清')
    const font = `${el.fontSize}px ${FONT}`
    const lines = wrapSegments(segs, el.w, font, '　')
    const lh = Math.round(el.fontSize * 1.5)
    lines.forEach((line, idx) => {
      drawText(line, anchorX(el.x, el.w, el.align), y + el.fontSize + idx * lh, font, el.color, el.align)
    })
  }

  const renderText = (el: TextElement, y: number) => {
    const resolved = resolveTextContent(el, computed)
    if (resolved === null) return
    const font = `${el.bold ? '700 ' : ''}${el.fontSize}px ${FONT}`
    const lines = wrapParagraphs(resolved, el.w, font)
    lines.forEach((line, idx) => {
      drawText(line, anchorX(el.x, el.w, el.align), y + el.fontSize + idx * el.lineHeight, font, el.color, el.align)
    })
  }

  const renderImage = (el: ImageElement, y: number) => {
    const captionH = el.caption?.trim() ? el.captionSize + 8 : 0
    const imgBoxH = Math.max(16, el.h - captionH)
    const img = el.src ? loadedImages.get(el.src) : undefined
    if (img) {
      const imgW = Number(img.naturalWidth || img.width || 0)
      const imgH = Number(img.naturalHeight || img.height || 0)
      let dw = el.w
      let dh = imgBoxH
      let dx = el.x
      let dy = y
      if (el.keepAspect && imgW > 0 && imgH > 0) {
        const ratio = Math.min(el.w / imgW, imgBoxH / imgH)
        dw = imgW * ratio
        dh = imgH * ratio
        dx = el.x + (el.w - dw) / 2
        dy = y + (imgBoxH - dh) / 2
      }
      ctx.drawImage(img, dx, dy, dw, dh)
    }
    if (el.caption?.trim()) {
      const capFont = `${el.captionSize}px ${FONT}`
      drawText(
        fit(el.caption.trim(), el.w, capFont),
        el.x + el.w / 2,
        y + imgBoxH + el.captionSize + 2,
        capFont,
        '#333333',
        'center',
      )
    }
  }

  for (const el of template.elements) {
    if (!el.visible) continue
    const shift = tableEl && el.id !== tableEl.id && el.y >= tableBottom - 4 ? overflowY : 0
    const drawY = el.y + shift
    switch (el.type) {
      case 'title':
        renderTitle(el, drawY)
        break
      case 'meta':
        renderMeta(el, drawY)
        break
      case 'table':
        renderTable(el, drawY)
        break
      case 'settlement':
        renderSettlement(el, drawY)
        break
      case 'text':
        renderText(el, drawY)
        break
      case 'image':
        renderImage(el, drawY)
        break
    }
  }

  ctx.restore()
  return { width: W, height: H }
}

// ---------- 纯文字版 ----------
const dispWidth = (s: string) => {
  let w = 0
  for (const ch of s) w += ch.charCodeAt(0) > 0xff ? 2 : 1
  return w
}

const padCell = (value: string, width: number, align: Align = 'left'): string => {
  let text = String(value ?? '')
  if (dispWidth(text) > width) {
    let out = ''
    let acc = 0
    for (const ch of text) {
      const cw = ch.charCodeAt(0) > 0xff ? 2 : 1
      if (acc + cw > width - 1) break
      out += ch
      acc += cw
    }
    text = `${out}…`
  }
  const space = Math.max(0, width - dispWidth(text))
  if (align === 'right') return ' '.repeat(space) + text
  if (align === 'center') {
    const left = Math.floor(space / 2)
    return ' '.repeat(left) + text + ' '.repeat(space - left)
  }
  return text + ' '.repeat(space)
}

/** 生成整齐的纯文字版销售单：只含客户可见信息，不含成本 / 利润 / 供应商 / 提成。 */
export function formatSalesNoteText(order: Order, shop?: SalesNoteShopInfo): string {
  const c = computeOrderData(order)
  const lines: string[] = []

  const shopName = shop?.name?.trim() || '味都美副食'
  lines.push(shopName.endsWith('销售单') ? shopName : `${shopName}销售单`)
  if (shop?.address?.trim()) lines.push(`地址：${shop.address.trim()}`)
  if (shop?.phone?.trim()) lines.push(`电话：${shop.phone.trim()}`)
  lines.push('')
  lines.push(`单号：${order.order_no}`)
  lines.push(`客户：${order.customer_name || '—'}${order.customer_phone ? `　电话：${order.customer_phone}` : ''}`)
  lines.push(`时间：${order.created_at ? formatDate(order.created_at) : '—'}`)
  if (order.delivered_at) lines.push(`送达时间：${formatDate(order.delivered_at)}`)
  lines.push('')

  const W = { idx: 4, name: 20, spec: 12, unit: 6, qty: 8, price: 10, amount: 10 }
  const divider = '-'.repeat(W.idx + W.name + W.spec + W.unit + W.qty + W.price + W.amount + 6)
  lines.push(
    [
      padCell('序号', W.idx, 'center'),
      padCell('商品', W.name),
      padCell('规格', W.spec, 'center'),
      padCell('单位', W.unit, 'center'),
      padCell('数量', W.qty, 'right'),
      padCell('单价', W.price, 'right'),
      padCell('金额', W.amount, 'right'),
    ].join(' '),
  )
  lines.push(divider)
  order.items.forEach((item, idx) => {
    lines.push(
      [
        padCell(String(idx + 1), W.idx, 'center'),
        padCell(item.spu_name || '—', W.name),
        padCell(item.sku_spec || '—', W.spec, 'center'),
        padCell(item.unit || '—', W.unit, 'center'),
        padCell(qtyText(item), W.qty, 'right'),
        padCell(formatQty(item.unit_price), W.price, 'right'),
        padCell(fmt2(item.amount), W.amount, 'right'),
      ].join(' '),
    )
  })
  lines.push(divider)

  if (c.freightLabel) lines.push(c.freightLabel)
  if (c.coupon > 0) lines.push(`优惠券抵扣：-¥${fmt2(c.coupon)}`)
  if (c.discount > 0) lines.push(`抹零：-¥${fmt2(c.discount)}`)
  if (c.returned > 0) lines.push(`退货冲抵：-¥${fmt2(c.returned)}`)
  lines.push(`应收合计：¥${fmt2(c.payableTotal)}（${rmbUpper(c.payableTotal)}）`)
  lines.push(`已收金额：¥${fmt2(order.paid_amount)}`)
  lines.push(`未付金额：${Number(order.unpaid_amount || 0) > 0 ? `¥${fmt2(order.unpaid_amount)}` : '已付清'}`)
  if (order.remark?.trim()) lines.push(`备注：${order.remark.trim()}`)
  lines.push('')
  lines.push('客户签收：________________　　支付方式：扫码________　现金________　转账________')

  return lines.join('\n')
}

// ---------- H5 导出 ----------
const imageCache = new Map<string, HTMLImageElement>()

function loadImageH5(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  const hit = imageCache.get(src)
  if (hit && hit.complete) return Promise.resolve(hit)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      imageCache.set(src, img)
      resolve(img)
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** H5 端渲染为 PNG DataURL 与 Blob（含收款码 / Logo 等图片图层）。 */
export async function renderSalesNoteH5(
  order: Order,
  template: SalesNoteTemplate,
): Promise<{ dataUrl: string; blob: Blob | null }> {
  const { width, height, scale } = computeSalesNoteLayout(order, template)
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return { dataUrl: '', blob: null }

  const loaded = new Map<string, HTMLImageElement>()
  const srcs = template.elements
    .filter((e): e is ImageElement => e.type === 'image' && e.visible && Boolean(e.src))
    .map((e) => e.src)
  await Promise.all(
    srcs.map(async (src) => {
      const img = await loadImageH5(src)
      if (img) loaded.set(src, img)
    }),
  )

  renderSalesNoteToContext(ctx, order, template, loaded)
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png')
  })
  return { dataUrl: canvas.toDataURL('image/png'), blob }
}

/** H5 端复制图片到剪贴板，浏览器不支持时返回 false。 */
export function copyImageBlobH5(blob: Blob | null): Promise<boolean> {
  return new Promise((resolve) => {
    if (!blob || typeof navigator === 'undefined' || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
      resolve(false)
      return
    }
    navigator.clipboard
      .write([new ClipboardItem({ 'image/png': blob })])
      .then(() => resolve(true))
      .catch(() => resolve(false))
  })
}

/** H5 端下载 PNG；dataUrl 为空时跳过。 */
export function downloadDataUrlH5(dataUrl: string, filename: string): void {
  if (!dataUrl) return
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}
