/**
 * 坐标系转换工具:WGS-84 / GCJ-02 / BD-09 互转
 * - GCJ-02:高德、腾讯地图使用
 * - BD-09:百度地图使用
 * - WGS-84:国际标准(GPS 原始坐标)
 *
 * 迁移说明:与 mapdemo2/src/utils/coordTransform.js 逐行等价,仅补类型注解,
 * 纯数学算法,无平台 API 依赖,不需要任何逻辑改动。
 */

export type CoordType = 'WGS-84' | 'GCJ-02' | 'BD-09';

export type LatLng = { lng: number; lat: number };

const PI = Math.PI;
const X_PI = (PI * 3000.0) / 180.0;
const A = 6378245.0; // 长半轴
const EE = 0.00669342162296594323; // 扁率

function transformLat(x: number, y: number): number {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300 * Math.sin((x * PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

/** 判断坐标是否在中国境外(境外不做 GCJ-02 偏移) */
function outOfChina(lng: number, lat: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

/** WGS-84 → GCJ-02 */
export function wgs84ToGcj02(lng: number, lat: number): LatLng {
  if (outOfChina(lng, lat)) {
    return { lng, lat };
  }
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);
  return { lng: lng + dLng, lat: lat + dLat };
}

/** GCJ-02 → WGS-84(近似逆变换) */
export function gcj02ToWgs84(lng: number, lat: number): LatLng {
  const gcj = wgs84ToGcj02(lng, lat);
  const dLng = gcj.lng - lng;
  const dLat = gcj.lat - lat;
  return { lng: lng - dLng, lat: lat - dLat };
}

/** GCJ-02 → BD-09 */
export function gcj02ToBd09(lng: number, lat: number): LatLng {
  const z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * X_PI);
  const theta = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * X_PI);
  return {
    lng: z * Math.cos(theta) + 0.0065,
    lat: z * Math.sin(theta) + 0.006,
  };
}

/** BD-09 → GCJ-02 */
export function bd09ToGcj02(lng: number, lat: number): LatLng {
  const x = lng - 0.0065;
  const y = lat - 0.006;
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * X_PI);
  const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * X_PI);
  return { lng: z * Math.cos(theta), lat: z * Math.sin(theta) };
}

/** WGS-84 → BD-09 */
export function wgs84ToBd09(lng: number, lat: number): LatLng {
  const gcj = wgs84ToGcj02(lng, lat);
  return gcj02ToBd09(gcj.lng, gcj.lat);
}

/** BD-09 → WGS-84 */
export function bd09ToWgs84(lng: number, lat: number): LatLng {
  const gcj = bd09ToGcj02(lng, lat);
  return gcj02ToWgs84(gcj.lng, gcj.lat);
}

/**
 * 将任意已知坐标系的经纬度转为目标坐标系
 * @param lng 经度
 * @param lat 纬度
 * @param fromType 原坐标系:WGS-84 / GCJ-02 / BD-09(大小写不敏感,缺省按 GCJ-02)
 * @param toType 目标坐标系:WGS-84 / GCJ-02 / BD-09(同上)
 */
export function transformCoord(
  lng: number,
  lat: number,
  fromType?: string,
  toType?: string
): LatLng {
  const from = (fromType || 'GCJ-02').toUpperCase();
  const to = (toType || 'GCJ-02').toUpperCase();
  if (from === to) {
    return { lng, lat };
  }
  // 先归一到 GCJ-02 再转目标系
  let gcj: LatLng;
  if (from === 'WGS-84') {
    gcj = wgs84ToGcj02(lng, lat);
  } else if (from === 'BD-09') {
    gcj = bd09ToGcj02(lng, lat);
  } else {
    gcj = { lng, lat };
  }
  if (to === 'GCJ-02') return gcj;
  if (to === 'WGS-84') return gcj02ToWgs84(gcj.lng, gcj.lat);
  if (to === 'BD-09') return gcj02ToBd09(gcj.lng, gcj.lat);
  return gcj;
}
