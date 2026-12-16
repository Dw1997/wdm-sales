// src/utils/messageNav.ts - 消息点击跳转 URL 解析与导航。

const APPROVAL_URL_MAP: Record<string, string> = {
  customer_pending_review: '/pages/home/approvals/customer',
  order_pending_approval: '/pages/home/approvals/order',
  credit_application: '/pages/home/approvals/credit',
  return_pending: '/pages/home/approvals/return',
}

const TAB_BAR_PAGES = [
  '/pages/home/index',
  '/pages/trip/index',
  '/pages/customers/index',
  '/pages/me/index',
]

export function resolveMessageUrl(msg: { type?: string; link?: string | null }): string {
  const link = typeof msg.link === 'string' ? msg.link.trim() : ''
  if (link.startsWith('/pages/')) return link

  if (msg.type && APPROVAL_URL_MAP[msg.type]) return APPROVAL_URL_MAP[msg.type]

  const orderMatch = link.match(/\/orders\/(\d+)/)
  if (orderMatch) return `/pages/order/detail?id=${orderMatch[1]}`

  if (link.includes('/customers/pending')) return '/pages/home/approvals/customer'
  if (link.includes('/credit-applications')) return '/pages/home/approvals/credit'
  if (link.includes('/return-orders')) return '/pages/home/approvals/return'

  return '/pages/messages/index'
}

export function navigateToMessage(msg: { id?: number; type?: string; link?: string | null }) {
  const url = resolveMessageUrl(msg)
  const path = url.split('?')[0]
  if (TAB_BAR_PAGES.includes(path)) {
    uni.switchTab({ url: path })
    return
  }
  uni.navigateTo({ url })
}
