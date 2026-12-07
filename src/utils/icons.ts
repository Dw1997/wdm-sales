/**
 * 全端通用线性矢量图标库（H5 / 微信小程序 / App 均兼容）。
 * 通过 encodeURIComponent 输出 data:image/svg+xml，避免 uni-app <image> 双引号截断。
 */

const ICON_PATHS = {
  chart: '<path d="M4 20h16"/><path d="M7 16v-5"/><path d="M12 16V8"/><path d="M17 16v-8"/>',
  megaphone:
    '<path d="M3 11v2a1 1 0 0 0 1 1h2l4 4v-9l-4 1H4a1 1 0 0 0-1 1z"/><path d="M10 9l8-4v14l-8-4"/><path d="M21 9.5a3.5 3.5 0 0 1 0 5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  clipboardCheck:
    '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 11l2 2 4-4"/><path d="M9 16h6"/>',
  clipboard:
    '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 10h6"/><path d="M9 14h6"/><path d="M9 18h4"/>',
  package:
    '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5"/><path d="M12 12v9"/><path d="M12 12L4 7.5"/>',
  creditCard: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  users:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.2"/>',
  yen: '<path d="M6 4l6 8 6-8"/><path d="M12 12v8"/><path d="M8 14h8"/><path d="M8 18h8"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2.5 4h2.5l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.8a1.5 1.5 0 0 0 1.4-1l2.1-7.4H6"/>',
  phone:
    '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mapPin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  truck:
    '<rect x="1" y="4" width="14" height="12" rx="1.5"/><path d="M15 8h4.5l3 3.5V16h-7.5"/><circle cx="5.5" cy="18" r="2"/><circle cx="18.5" cy="18" r="2"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
  message:
    '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4"/><path d="M8 3v4"/><path d="M3 10h18"/>',
  image:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5-9 9"/>',
  ticket:
    '<path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2.5 2.5 0 0 0 0-5z"/><path d="M13 5v14"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>',
  receipt:
    '<path d="M4 3v18l2.5-1.8L9 21l3-2 3 2 2.5-1.8L20 21V3z"/><path d="M8 8h8"/><path d="M8 12h8"/><path d="M8 16h5"/>',
  fileText:
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>',
  inbox:
    '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  rotateCcw: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
} as const

export type IconName = keyof typeof ICON_PATHS

const cache = new Map<string, string>()

export function svgIcon(name: IconName, color = '#2563eb', strokeWidth = 2.1): string {
  const key = `${name}:${color}:${strokeWidth}`
  const hit = cache.get(key)
  if (hit) return hit
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`
  const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`
  cache.set(key, uri)
  return uri
}

const EMOJI_MAP: Record<string, IconName> = {
  '📊': 'chart',
  '📣': 'megaphone',
  '🔔': 'bell',
  '📝': 'clipboardCheck',
  '📋': 'clipboard',
  '📦': 'package',
  '💳': 'creditCard',
  'ℹ️': 'info',
  '👥': 'users',
  '👤': 'user',
  '🏷️': 'tag',
  '🏷': 'tag',
  '💴': 'yen',
  '💰': 'yen',
  '🛒': 'cart',
  '📞': 'phone',
  '📍': 'mapPin',
  '🚚': 'truck',
  '🚛': 'truck',
  '🛵': 'truck',
  '🏬': 'package',
  '✅': 'checkCircle',
  '💬': 'message',
  '🗓️': 'calendar',
  '🗓': 'calendar',
  '📅': 'calendar',
  '🖼️': 'image',
  '🖼': 'image',
  '🎟️': 'ticket',
  '🎟': 'ticket',
  '🎁': 'gift',
  '🔍': 'search',
  '🧾': 'receipt',
  '📄': 'fileText',
  '📭': 'inbox',
  '🔒': 'lock',
}

export function resolveIconName(input?: string, fallback: IconName = 'inbox'): IconName {
  if (!input) return fallback
  if (input in ICON_PATHS) return input as IconName
  return EMOJI_MAP[input] || fallback
}
