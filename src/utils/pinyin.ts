import { pinyin } from 'pinyin-pro'

const abbrCache = new Map<string, string>()
const MAX_CACHE_SIZE = 3000

/**
 * 提取文本的小写拼音首字母，保留英文字母与数字，去除标点与多余空白。
 * 示例：`"大红八角 500g"` -> `"dhbj500g"`，`"永兴调料厂"` -> `"yxtlc"`
 */
export function toPinyinAbbr(text: string): string {
  const raw = text.trim()
  if (!raw) return ''
  const cached = abbrCache.get(raw)
  if (cached !== undefined) return cached

  const firstLetters = pinyin(raw, {
    pattern: 'first',
    toneType: 'none',
    type: 'array',
    nonZh: 'consecutive',
  })
  const abbr = firstLetters
    .map((seg) => seg.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .join('')

  if (abbrCache.size >= MAX_CACHE_SIZE) {
    abbrCache.clear()
  }
  abbrCache.set(raw, abbr)
  return abbr
}

/**
 * 判断单个文本是否命中搜索词（原文模糊匹配 + 拼音首字母缩写匹配，大小写不敏感，空格多词 AND 匹配）。
 */
export function matchPinyin(text: string | null | undefined, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!tokens.length) return true
  if (!text) return false
  const lower = text.toLowerCase()
  const abbr = toPinyinAbbr(text)
  return tokens.every((token) => lower.includes(token) || abbr.includes(token))
}

/**
 * 判断多个字段组合是否命中搜索词（支持跨字段空格多词 AND 匹配，每词命中任一字段原文或拼音首字母即可）。
 */
export function matchAnyPinyin(
  fields: Array<string | number | null | undefined>,
  query: string,
): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!tokens.length) return true
  const pairs = fields
    .map((f) => (f == null ? '' : String(f).trim()))
    .filter(Boolean)
    .map((text) => ({ lower: text.toLowerCase(), abbr: toPinyinAbbr(text) }))
  if (!pairs.length) return false
  return tokens.every((token) =>
    pairs.some((item) => item.lower.includes(token) || item.abbr.includes(token)),
  )
}
