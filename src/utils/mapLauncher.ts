/**
 * 外部地图探测与唤起工具(React Native 版)
 * 步骤 1:探测全部已安装地图(Android 用包名 scheme,iOS 用 URL Scheme 真实探测)
 * 步骤 2:弹 ActionSheet,列表 = 已安装地图 + 平台兜底项
 *        iOS 兜底项为 Apple 地图;Android 兜底项为「用系统地图打开」(geo: URI,仅定位)
 * 步骤 3:唤起失败时降级打开网页版地图
 * 两种唤起模式:
 *   - view 查看位置:各家标注点页面,仅在地图上定位该点
 *   - navi 导航:各家路线规划页面(停在选择路线页,由用户确认后再开始导航)
 * 坐标系约定:高德/腾讯/Apple 使用 GCJ-02,百度使用 BD-09(唤起前统一转换)
 *
 * 迁移说明(mapdemo2/src/utils/mapLauncher.js → 本文件):
 * - `uni.getSystemInfoSync().platform` → `Platform.OS`
 * - `plus.runtime.isApplicationExist({pname|action})` → `Linking.canOpenURL(scheme)`
 *   ⚠️ Android 11+ 必须在 manifest 声明 <queries>,iOS 必须配 LSApplicationQueriesSchemes,
 *   否则 canOpenURL 恒为 false 且不报错(见方案文档 §5.4,已在 Phase 6 的 app.json/config plugin 处理)
 * - `plus.runtime.openURL(uri, onError)` → `Linking.canOpenURL(uri)` 预判 + `Linking.openURL(uri)`,
 *   false 或抛错均走原「未能唤起{name}」分支
 * - Android `plus.android.Intent.createChooser` → `Linking.sendIntent('android.intent.action.VIEW', { data })`
 * - `uni.showActionSheet` → 由调用方(EmbeddedMapCard 组件)注入 `showActionSheetWithOptions`,
 *   本文件不直接依赖 React Context;`uni.showToast` 同理注入 `showToast`
 * - MAP_APPS 的 URI 拼接规则逐字段照搬 mapdemo2,不做任何「凭 RN 经验重新推导」的改动
 */
import * as ExpoLinking from 'expo-linking';
import { Platform } from 'react-native';
import { transformCoord, type LatLng } from '@/utils/coordTransform';
import type { LocationBlockData } from '@/types/protocol';

/**
 * 腾讯地图开发者 key(使用腾讯地图前必须填写)
 * 腾讯 URI 调起的 referer 要求是 lbs.qq.com 申请的开发者 key,填应用名会唤起但不定位
 * 导出原因:静态地图 Mock 也复用同一个 key,避免同一凭据在多个文件里各写一份
 * 实测现状:该 key 已开通 WebServiceAPI 能真出图,但静态图日配额只有 1 次,
 * 第二次起返回 status 121,因此 Demo 实际大多走本地兜底底图
 */
export const TENCENT_KEY = 'B4SBZ-3B463-T5Z3L-R4A4H-MAD6T-RIFYB';

/**
 * 高德 Web服务 key(仅用于静态地图出图;唤起高德 App 的 URI 不需要 key)
 * 必须是「服务平台 = Web服务」的 key:实测另一个绑给 JS API 的 key 调 restapi
 * 会返回 infocode 10009 USERKEY_PLAT_NOMATCH,而本 key 连续六次出图全部成功
 * 与腾讯同一参数(`600*300&scale=2`)相比体积降 5.2 倍(224KB vs 1.17MB)
 * 正式接入后端后该 key 与 TENCENT_KEY 都应从前端包中删除(web 服务凭据不该下发到客户端)
 * 已确认:本期沿用 mapdemo2 现有明文 key,不做环境变量改造(见方案文档 §6.1)
 */
export const AMAP_KEY = '88d2f0c048fe181c6227529318a6cd40';

/** 唤起模式:查看位置 / 导航(路线规划) */
const MODE_VIEW = 'view';
const MODE_NAVI = 'navi';
export type MapMode = typeof MODE_VIEW | typeof MODE_NAVI;

export type MapLocation = Pick<LocationBlockData, 'lat' | 'lng'> & {
  name?: string;
  address?: string;
  coordType?: string;
};

type BuiltUriFn = (loc: MapLocation, c: LatLng) => string;

type MapApp = {
  key: string;
  name: string;
  androidPkg?: string;
  iosScheme?: string;
  coordType: string;
  buildViewUri?: BuiltUriFn;
  buildUri?: BuiltUriFn;
  buildFallbackUri?: BuiltUriFn;
  iosBuildViewUri?: BuiltUriFn;
  iosBuildUri?: BuiltUriFn;
  webUrl: BuiltUriFn;
  webNaviUrl: BuiltUriFn;
};

/** 支持的外部地图应用定义 */
const MAP_APPS: MapApp[] = [
  {
    key: 'amap',
    name: '高德地图',
    androidPkg: 'com.autonavi.minimap',
    iosScheme: 'iosamap://',
    coordType: 'GCJ-02',
    // 查看位置:高德地图标注点(viewMap);dev=0 表示坐标已是 GCJ-02
    buildViewUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `androidamap://viewMap?sourceApplication=AIDemo&poiname=${name}&lat=${c.lat}&lon=${c.lng}&dev=0`;
    },
    iosBuildViewUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `iosamap://viewMap?sourceApplication=AIDemo&poiname=${name}&lat=${c.lat}&lon=${c.lng}&dev=0`;
    },
    // 导航:路线规划页面(停在选择路线页,不直接开始导航);t=0 驾车,起点留空取当前位置
    // Android 官方文档示例为 amapuri://route/plan/,老协议 androidamap://route 作为回退
    buildUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `amapuri://route/plan/?sourceApplication=AIDemo&sid=&slat=&slon=&sname=&did=&dlat=${c.lat}&dlon=${c.lng}&dname=${name}&dev=0&t=0`;
    },
    buildFallbackUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `androidamap://route?sourceApplication=AIDemo&dlat=${c.lat}&dlon=${c.lng}&dname=${name}&dev=0&t=0`;
    },
    iosBuildUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `iosamap://path?sourceApplication=AIDemo&dlat=${c.lat}&dlon=${c.lng}&dname=${name}&dev=0&t=0`;
    },
    webUrl(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `https://uri.amap.com/marker?position=${c.lng},${c.lat}&name=${name}&src=AIDemo&callnative=0`;
    },
    webNaviUrl(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `https://uri.amap.com/navigation?to=${c.lng},${c.lat},${name}&mode=car&policy=0&src=AIDemo&callnative=0`;
    },
  },
  {
    key: 'baidu',
    name: '百度地图',
    androidPkg: 'com.baidu.BaiduMap',
    iosScheme: 'baidumap://',
    coordType: 'BD-09',
    // 查看位置:自定义打点(marker),title 必填,content 选填
    buildViewUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      const addr = encodeURIComponent(loc.address || '');
      return `baidumap://map/marker?location=${c.lat},${c.lng}&title=${name}&content=${addr}&coord_type=bd09ll&src=android.AIDemo`;
    },
    iosBuildViewUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      const addr = encodeURIComponent(loc.address || '');
      return `baidumap://map/marker?location=${c.lat},${c.lng}&title=${name}&content=${addr}&coord_type=bd09ll&src=ios.AIDemo`;
    },
    // 导航:路线规划页面(direction),mode=driving 驾车
    buildUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `baidumap://map/direction?destination=latlng:${c.lat},${c.lng}|name:${name}&mode=driving&coord_type=bd09ll&src=android.AIDemo`;
    },
    iosBuildUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `baidumap://map/direction?destination=latlng:${c.lat},${c.lng}|name:${name}&mode=driving&coord_type=bd09ll&src=ios.AIDemo`;
    },
    webUrl(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      const addr = encodeURIComponent(loc.address || '');
      return `https://api.map.baidu.com/marker?location=${c.lat},${c.lng}&title=${name}&content=${addr}&output=html&src=AIDemo&coord_type=gcj02`;
    },
    webNaviUrl(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `https://api.map.baidu.com/direction?destination=latlng:${c.lat},${c.lng}|name:${name}&mode=driving&output=html&src=AIDemo&coord_type=gcj02`;
    },
  },
  {
    key: 'tencent',
    name: '腾讯地图',
    androidPkg: 'com.tencent.map',
    iosScheme: 'qqmap://',
    coordType: 'GCJ-02',
    // 查看位置:地点标注(marker);marker 内 key:value 用分号分隔,值内分号冒号已编码
    buildViewUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      const addr = encodeURIComponent(loc.address || '');
      return `qqmap://map/marker?marker=coord:${c.lat},${c.lng};title:${name};addr:${addr}&referer=${TENCENT_KEY}`;
    },
    iosBuildViewUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      const addr = encodeURIComponent(loc.address || '');
      return `qqmap://map/marker?marker=coord:${c.lat},${c.lng};title:${name};addr:${addr}&referer=${TENCENT_KEY}`;
    },
    // 导航:路线规划页面(routeplan);终点坐标参数名必须是 tocoord(旧代码的 tol atlng 不被识别)
    buildUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `qqmap://map/routeplan?type=drive&to=${name}&tocoord=${c.lat},${c.lng}&policy=0&referer=${TENCENT_KEY}`;
    },
    iosBuildUri(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `qqmap://map/routeplan?type=drive&to=${name}&tocoord=${c.lat},${c.lng}&policy=0&referer=${TENCENT_KEY}`;
    },
    webUrl(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `https://apis.map.qq.com/uri/v1/marker?marker=coord:${c.lat},${c.lng};title:${name}&referer=${TENCENT_KEY}`;
    },
    webNaviUrl(loc, c) {
      const name = encodeURIComponent(loc.name || '');
      return `https://apis.map.qq.com/uri/v1/routeplan?type=drive&to=${name}&tocoord=${c.lat},${c.lng}&policy=0&referer=${TENCENT_KEY}`;
    },
  },
];

/** Apple 地图(仅 iOS 默认可用,无需探测) */
const APPLE_MAP: MapApp = { key: 'apple', name: 'Apple 地图', coordType: 'GCJ-02', webUrl: () => '', webNaviUrl: () => '' };

/** Android 兜底项文案:用 geo: URI 交给系统地图打开该点(geo: 只能定位,不支持导航) */
const OTHER_MAPS_LABEL = '用系统地图打开';

const isIOSPlatform = () => Platform.OS === 'ios';

/** 调用方(通常是 EmbeddedMapCard 组件)注入的 UI 能力,避免纯逻辑文件直接依赖 React Context */
export type MapLauncherUI = {
  showActionSheet: (options: { options: string[]; cancelButtonIndex: number }, callback: (buttonIndex?: number) => void) => void;
  showToast: (message: string) => void;
};

/** 网页版兜底(按模式选标注点或路线规划页) */
async function openWebMap(location: MapLocation, mode: string, ui: MapLauncherUI) {
  const { lng, lat } = transformCoord(location.lng, location.lat, location.coordType, 'GCJ-02');
  const amap = MAP_APPS[0];
  const url = mode === MODE_VIEW ? amap.webUrl(location, { lng, lat }) : amap.webNaviUrl(location, { lng, lat });
  try {
    await ExpoLinking.openURL(url);
  } catch (e) {
    console.error('打开网页版地图失败:', e);
    ui.showToast('未能打开网页版地图');
  }
}

/** 通过 URI Scheme 唤起指定地图,失败时走 fallbackUri 回退(仅 Android 高德导航需要) */
async function launchAppOnApp(app: MapApp, location: MapLocation, mode: string, ui: MapLauncherUI) {
  // 腾讯 URI 调起的 referer 必须是开发者 key,未配置时唤起后不会定位,直接提示避免无效跳转
  if (app.key === 'tencent' && !TENCENT_KEY) {
    ui.showToast('腾讯地图需配置开发者 key');
    return;
  }
  const { lng, lat } = transformCoord(location.lng, location.lat, location.coordType, app.coordType);
  const isIOS = isIOSPlatform();
  const isView = mode === MODE_VIEW;
  let uri = '';
  let fallbackUri = '';
  if (app === APPLE_MAP) {
    // Apple 地图:查看位置用 ll + q 标注,导航用 daddr 进入路线
    uri = isView
      ? `maps://?ll=${lat},${lng}&q=${encodeURIComponent(location.name || '')}`
      : `maps://?daddr=${lat},${lng}&dirflg=d`;
  } else if (isView) {
    uri = isIOS ? app.iosBuildViewUri!(location, { lng, lat }) : app.buildViewUri!(location, { lng, lat });
  } else {
    uri = isIOS ? app.iosBuildUri!(location, { lng, lat }) : app.buildUri!(location, { lng, lat });
    // 新协议唤起失败时回退老协议(仅 Android 高德路线规划需要)
    if (!isIOS && app.buildFallbackUri) {
      fallbackUri = app.buildFallbackUri(location, { lng, lat });
    }
  }

  const canOpen = await tryCanOpenURL(uri);
  if (canOpen) {
    await ExpoLinking.openURL(uri);
    return;
  }
  if (fallbackUri) {
    const canOpenFallback = await tryCanOpenURL(fallbackUri);
    if (canOpenFallback) {
      await ExpoLinking.openURL(fallbackUri);
      return;
    }
  }
  ui.showToast(`未能唤起${app.name}`);
}

async function tryCanOpenURL(url: string): Promise<boolean> {
  if (!url) return false;
  try {
    return await ExpoLinking.canOpenURL(url);
  } catch (e) {
    console.warn(`canOpenURL(${url}) 异常:`, e);
    return false;
  }
}

/**
 * Android 兜底:用 geo: URI 交给系统地图打开该点
 * geo: 只能定位,不保证进入导航
 * 坐标统一转 GCJ-02(国内地图应用通常自行纠偏,各家行为需真机实测)
 *
 * 与 mapdemo2 原方案的偏差说明:原计划用 `Linking.sendIntent('android.intent.action.VIEW', {...})`
 * 等价替代 `Intent.createChooser`,但 expo-linking 的 `sendIntent` 第二个参数是 Intent 的
 * extras(key-value 数组),不是 Intent.setData(uri),无法用来打开一个 URI,故直接用
 * `Linking.openURL(geoUri)` —— Android 系统对 geo: URI 本身就会在多候选应用间弹系统级
 * 选择框(除非 ROM 只有一个候选直接打开),行为与原 mapdemo2 记录的
 * 「部分 ROM 只有单一候选时会直接打开,故文案不承诺选择器」一致,不需要额外封装
 */
async function openSystemChooser(location: MapLocation, ui: MapLauncherUI) {
  const { lng, lat } = transformCoord(location.lng, location.lat, location.coordType, 'GCJ-02');
  const label = encodeURIComponent(location.name || '');
  const geoUri = `geo:0,0?q=${lat},${lng}${label ? `(${label})` : ''}`;
  // 交给系统处理 geo: 链接,无应用可处理时降级网页版
  const canOpen = await tryCanOpenURL(geoUri);
  if (canOpen) {
    await ExpoLinking.openURL(geoUri);
  } else {
    await openWebMap(location, MODE_VIEW, ui);
  }
}

/** 用户从 ActionSheet 选中某项:前 N 项为已安装地图,末项为平台兜底 */
function onMapSelected(index: number, installed: MapApp[], location: MapLocation, mode: string, ui: MapLauncherUI) {
  const app = installed[index];
  if (app) {
    void launchAppOnApp(app, location, mode, ui);
    return;
  }
  // 末项兜底:iOS 用 Apple 地图,Android 交给系统地图
  if (isIOSPlatform()) {
    void launchAppOnApp(APPLE_MAP, location, mode, ui);
  } else {
    void openSystemChooser(location, ui);
  }
}

/** 探测单个地图 App 是否已安装:iOS 用 scheme 前缀,Android 用包名转 scheme(需在 manifest 声明 <queries>) */
async function isMapInstalled(app: MapApp): Promise<boolean> {
  if (isIOSPlatform()) {
    return app.iosScheme ? tryCanOpenURL(app.iosScheme) : false;
  }
  return app.androidPkg ? tryCanOpenURL(`${app.androidPkg}://`) : false;
}

/**
 * 打开外部地图
 * @param location location block:{ name, address, lat, lng, coordType, staticMapUrl }
 * @param mode 'view' 查看位置(标注点) | 'navi' 导航(路线规划页),默认 navi
 * @param ui 由调用方组件注入的 ActionSheet / Toast 能力(见 MapLauncherUI)
 */
export async function openExternalMap(location: MapLocation, mode: string, ui: MapLauncherUI) {
  if (!location || location.lat == null || location.lng == null) {
    ui.showToast('缺少站点坐标');
    return;
  }

  // 步骤 1:探测全部已安装地图(Android 用包名,iOS 用 scheme 真实探测)
  const isIOS = isIOSPlatform();
  const probeResults = await Promise.all(MAP_APPS.map((app) => isMapInstalled(app)));
  let installed = MAP_APPS.filter((_, i) => probeResults[i]);
  if (isIOS && installed.length === 0) {
    // iOS 探测依赖 LSApplicationQueriesSchemes;配置未生效时会全部返回 false,
    // 此时保守列出全部候选,避免丢失可用地图(点击未安装项会有 toast 提示)
    installed = MAP_APPS.slice();
  }

  // 步骤 2:弹列表,末项为平台兜底(iOS:Apple 地图 / Android:用系统地图打开),再加一个「取消」
  const itemList = installed.map((app) => app.name);
  itemList.push(isIOS ? APPLE_MAP.name : OTHER_MAPS_LABEL);
  itemList.push('取消');
  const cancelButtonIndex = itemList.length - 1;
  ui.showActionSheet({ options: itemList, cancelButtonIndex }, (buttonIndex) => {
    if (buttonIndex === undefined || buttonIndex === cancelButtonIndex) return;
    onMapSelected(buttonIndex, installed, location, mode || MODE_NAVI, ui);
  });
}
