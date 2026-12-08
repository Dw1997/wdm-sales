// src/utils/location.ts - 当前位置定位、逆地理编码与系统收货地点匹配。
import { regionApi } from '@/api'
import type { RegionNode, RegionSelection } from '@/types'

export interface LocateAddressResult {
  latitude: number
  longitude: number
  province: string
  city: string
  district: string
  town: string
  detail: string
  formattedAddress: string
}

interface RawAppAddress {
  province?: string
  city?: string
  district?: string
  street?: string
  streetNum?: string
  poiName?: string
}

interface AMapAddressComponent {
  province?: string
  city?: string | string[]
  district?: string
  township?: string
  street?: string
  streetNumber?: string
  building?: string
  neighborhood?: string
}

interface AMapRegeocodeResult {
  regeocode?: {
    formattedAddress?: string
    addressComponent?: AMapAddressComponent
  }
}

function asStr(v?: string | string[]): string {
  if (Array.isArray(v)) return v[0] || ''
  return v || ''
}

function buildDetail(parts: Array<string | undefined>): string {
  const uniq: string[] = []
  for (const raw of parts) {
    const s = (raw || '').trim()
    if (!s) continue
    if (uniq.some((u) => u.includes(s))) continue
    uniq.push(s)
  }
  return uniq.join('')
}

function stripRegionPrefix(full: string, parts: string[]): string {
  let rest = (full || '').trim()
  for (const p of parts) {
    const s = (p || '').trim()
    if (s && rest.startsWith(s)) {
      rest = rest.slice(s.length).trim()
    }
  }
  return rest
}

// #ifdef H5
function reverseGeocodeH5(lat: number, lng: number): Promise<Omit<LocateAddressResult, 'latitude' | 'longitude'> | null> {
  return new Promise((resolve) => {
    const amap = (window as unknown as {
      AMap?: {
        plugin?: (name: string, cb: () => void) => void
        Geocoder?: new () => {
          getAddress: (lnglat: [number, number], cb: (status: string, result?: AMapRegeocodeResult) => void) => void
        }
      }
    }).AMap
    if (!amap?.plugin) {
      resolve(null)
      return
    }
    amap.plugin('AMap.Geocoder', () => {
      try {
        if (!amap.Geocoder) {
          resolve(null)
          return
        }
        const geocoder = new amap.Geocoder()
        geocoder.getAddress([lng, lat], (status, result) => {
          const regeo = result?.regeocode
          if (status !== 'complete' || !regeo) {
            resolve(null)
            return
          }
          const comp = regeo.addressComponent || {}
          const province = asStr(comp.province)
          const city = asStr(comp.city) || province
          const district = asStr(comp.district)
          const town = asStr(comp.township)
          const formattedAddress = regeo.formattedAddress || ''
          const detail =
            buildDetail([comp.street, comp.streetNumber, comp.neighborhood, comp.building]) ||
            stripRegionPrefix(formattedAddress, [province, city, district, town])
          resolve({
            province,
            city,
            district,
            town,
            detail,
            formattedAddress,
          })
        })
      } catch {
        resolve(null)
      }
    })
  })
}
// #endif

function parseAppAddress(addr?: RawAppAddress): Omit<LocateAddressResult, 'latitude' | 'longitude'> {
  const province = (addr?.province || '').trim()
  const city = (addr?.city || '').trim() || province
  const district = (addr?.district || '').trim()
  const detail = buildDetail([addr?.street, addr?.streetNum, addr?.poiName])
  const formattedAddress = buildDetail([province, city === province ? '' : city, district, detail])
  return {
    province,
    city,
    district,
    town: '',
    detail,
    formattedAddress,
  }
}

function guidePermissionSetting(onRetry?: () => void) {
  // #ifdef MP-WEIXIN
  uni.showModal({
    title: '需要定位权限',
    content: '获取当前位置需要开启定位权限，是否前往设置开启？',
    confirmText: '去设置',
    success: (r) => {
      if (r.confirm) {
        uni.openSetting({
          success: (s) => {
            if (s.authSetting?.['scope.userLocation']) onRetry?.()
          },
        })
      }
    },
  })
  return
  // #endif

  // #ifdef APP-PLUS
  uni.showModal({
    title: '需要定位权限',
    content: '获取当前位置需要开启定位权限，是否前往系统设置开启？',
    confirmText: '去设置',
    success: (r) => {
      if (!r.confirm) return
      try {
        if (plus.os.name !== 'Android') throw new Error('non-android')
        const main = plus.android.runtimeMainActivity()
        const pkgName = plus.android.invoke(main, 'getPackageName') as string
        const Intent = plus.android.importClass('android.content.Intent') as unknown as {
          new (): { setAction(action: string): void; setData(data: unknown): void }
        }
        const Uri = plus.android.importClass('android.net.Uri') as unknown as {
          parse(uri: string): unknown
        }
        const intent = new Intent()
        intent.setAction('android.settings.APPLICATION_DETAILS_SETTINGS')
        intent.setData(Uri.parse(`package:${pkgName}`))
        plus.android.invoke(main, 'startActivity', intent)
      } catch {
        uni.showToast({ title: '请在系统设置中开启定位权限', icon: 'none' })
      }
    },
  })
  return
  // #endif
}

/** 获取当前定位并解析结构化地址（兼容 H5 / App / 微信小程序）。 */
export function locateCurrentAddress(): Promise<LocateAddressResult> {
  return new Promise((resolve, reject) => {
    uni.getLocation({
      type: 'gcj02',
      geocode: true,
      success: async (res) => {
        const lat = res.latitude
        const lng = res.longitude
        const rawApp = (res as unknown as { address?: RawAppAddress }).address

        // 优先走后端逆地理编码：三端统一，且能拿到乡镇（town）去匹配 4 级收货地点
        let parsed: Omit<LocateAddressResult, 'latitude' | 'longitude'> | null = null
        try {
          const r = await regionApi.reverseGeocode(lat, lng)
          if (r && (r.formatted_address || r.detail)) {
            parsed = {
              province: r.province || '',
              city: r.city || '',
              district: r.district || '',
              town: r.town || '',
              detail: r.detail || '',
              formattedAddress: r.formatted_address || '',
            }
          }
        } catch {
          /* 后端未配置 Key 或网络波动：静默回退到本地解析 */
        }

        if (!parsed) {
          parsed = parseAppAddress(rawApp)
          // #ifdef H5
          if (!parsed.formattedAddress) {
            const h5 = await reverseGeocodeH5(lat, lng)
            if (h5) parsed = h5
          }
          // #endif
        }

        resolve({
          latitude: lat,
          longitude: lng,
          ...parsed,
        })
      },
      fail: (err) => {
        const errMsg = String((err as { errMsg?: string })?.errMsg || '')
        const denied =
          errMsg.includes('auth deny') ||
          errMsg.includes('authorize') ||
          errMsg.includes('denied')
        if (denied) {
          guidePermissionSetting()
          reject(new Error('未开启定位权限，请允许定位后重试'))
          return
        }
        reject(new Error('定位失败，请检查网络或定位开关后重试'))
      },
    })
  })
}

function toSelection(node: RegionNode): RegionSelection {
  const fullName = node.full_name || node.name
  const parts = fullName.split(' / ').map((s) => s.trim()).filter(Boolean)
  return {
    id: node.id,
    level: node.level,
    name: node.name,
    full_name: fullName,
    province: parts[0] || '',
    city: parts[1] || '',
    district: parts[2] || '',
    town: parts[3] || '',
  }
}

function fuzzyMatchName(target: string, candidate: string): boolean {
  const a = target.trim()
  const b = candidate.trim()
  if (!a || !b) return false
  if (a === b || a.includes(b) || b.includes(a)) return true
  const stripSuffix = (s: string) => s.replace(/(省|市|区|县|镇|乡|街道办事处|街道)$/, '')
  const sa = stripSuffix(a)
  const sb = stripSuffix(b)
  return Boolean(sa && sb && (sa === sb || sa.includes(sb) || sb.includes(sa)))
}

/** 按定位解析出的省/市/县/乡镇自动匹配系统内收货地点节点（优先乡镇 level=4，次选县区 level=3）。 */
export async function matchRegionNode(
  addr: Pick<LocateAddressResult, 'province' | 'city' | 'district' | 'town'>,
): Promise<RegionSelection | null> {
  try {
    if (addr.town) {
      const kw = [addr.district, addr.town].filter(Boolean).join(' ')
      const rows = await regionApi.list({ keyword: kw, limit: 20 })
      const hitTown = rows.find((n) => {
        if (n.level !== 4) return false
        const full = n.full_name || n.name
        const townOk = fuzzyMatchName(n.name, addr.town)
        const distOk = !addr.district || full.includes(addr.district) || fuzzyMatchName(full, addr.district)
        return townOk && distOk
      })
      if (hitTown) return toSelection(hitTown)
    }

    if (addr.district) {
      const kw = [addr.city && addr.city !== addr.province ? addr.city : '', addr.district]
        .filter(Boolean)
        .join(' ')
      const rows = await regionApi.list({ keyword: kw, limit: 20 })
      const hitDistrict = rows.find((n) => {
        if (n.level !== 3) return false
        const full = n.full_name || n.name
        const distOk = fuzzyMatchName(n.name, addr.district)
        const cityOk = !addr.city || full.includes(addr.city) || fuzzyMatchName(full, addr.city)
        return distOk && cityOk
      })
      if (hitDistrict) return toSelection(hitDistrict)
    }
  } catch {
    /* 地区匹配失败不阻断定位回填详细地址 */
  }
  return null
}
