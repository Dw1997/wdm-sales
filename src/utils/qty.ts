// src/utils/qty.ts - 数量阶梯步进与手动输入解析。

const STEP_TIERS = [0, 1, 2, 5, 10]

/** 加号：10 以下按阶梯跳档，10 以上按十位进档。 */
export function stepUpQty(current: number): number {
  const cur = Number.isFinite(current) && current > 0 ? current : 0
  if (cur < 10) {
    const next = STEP_TIERS.find((t) => t > cur)
    return next ?? 10
  }
  return (Math.floor(cur / 10) + 1) * 10
}

/** 减号：10 以上按十位退档，10 以下按阶梯回落，且不低于 min。 */
export function stepDownQty(current: number, min = 0): number {
  const cur = Number.isFinite(current) && current > 0 ? current : 0
  if (cur > 10) {
    const prev = (Math.ceil(cur / 10) - 1) * 10
    return Math.max(min, prev)
  }
  let next = 0
  for (let i = STEP_TIERS.length - 1; i >= 0; i--) {
    if (STEP_TIERS[i] < cur) {
      next = STEP_TIERS[i]
      break
    }
  }
  return Math.max(min, next)
}

export type ParseInputQtyResult =
  | { ok: true; value: number }
  | { ok: false; message: string }

/** 解析手动输入的数量；整数规格拒绝小数，小数规格保留 1 位小数。 */
export function parseInputQty(
  raw: string,
  options: { allowDecimal?: boolean; min?: number } = {},
): ParseInputQtyResult {
  const min = options.min ?? 0
  const allowDecimal = Boolean(options.allowDecimal)
  const trimmed = raw.trim()

  if (!trimmed) {
    return min <= 0
      ? { ok: true, value: 0 }
      : { ok: false, message: `数量至少为 ${min}` }
  }

  const num = Number(trimmed)
  if (!Number.isFinite(num) || num < 0) {
    return { ok: false, message: '请输入有效数量' }
  }

  if (num === 0) {
    return min <= 0
      ? { ok: true, value: 0 }
      : { ok: false, message: `数量至少为 ${min}` }
  }

  if (!allowDecimal && !Number.isInteger(num)) {
    return { ok: false, message: '该规格仅支持整数' }
  }

  const value = allowDecimal ? Math.round(num * 10) / 10 : num

  if (value <= 0) {
    return { ok: false, message: '请输入有效数量' }
  }

  if (value < min) {
    return { ok: false, message: `数量至少为 ${min}` }
  }

  return { ok: true, value }
}
