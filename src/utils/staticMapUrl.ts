/**
 * 静态地图 URL 构造器
 * ---------------------------------------------------------------------------
 * 定位说明:正式环境里这张图由**后端 Agent 调用地图官方 WebServiceAPI 生成**并放进
 * location block 的 staticMapUrl 字段,前端只负责显示,不参与出图、不持有 key。
 * 本文件存在的意义只有两个:
 *   1) Mock 阶段复用同一套 URL 规则,让「协议里有图 / 协议里没图」两条分支在 Demo
 *      里都能真实走通,而不是永远只显示本地兜底位图;
 *   2) 明确记录后端下发这张图时的来源与参数口径,便于联调对表。
 *
 * 坐标系:高德/腾讯吃 GCJ-02(与 Mock 的 coordType 一致,无需转换);百度吃 BD-09,
 * 传入 loc 时统一走 transformCoord 转换,避免坐标直接落到错误坐标系而不报错。
 *
 * 权限提醒:静态地图属于 WebServiceAPI,与 URI Scheme 调起是**两种不同的 key 权限**。
 * 常见的三种非图片响应都是 HTTP 200 + JSON(前端靠 <image> 的 onError 感知,不会报错):
 *   腾讯 `{"status":199}` 未开 WebServiceAPI 功能;`{"status":121}` 当日调用量达上限
 *   高德 `{"infocode":"10009"}` USERKEY_PLAT_NOMATCH —— key 绑定的平台不是「Web服务」
 *   (一个 key 只能绑一个平台,JS API/Android/iOS 的 key 调 restapi 都是这个错,得新建 Web服务 key)
 * 实测补充:`size=600*300&scale=2` 带 markers 出图,高德约 224KB,腾讯约 1.17MB(相差 5.2 倍),
 * 均已接近 319px 卡片在 3x 屏上的实际像素需求,再往下缩会糊;若要省流量优先降 scale 而不是降 size。
 *
 * 迁移说明:与 mapdemo2/src/utils/staticMapUrl.js 逻辑等价,仅补类型注解,
 * import 路径去掉 `.js` 后缀(RN/Metro 打包器解析 `@/utils/coordTransform` 即可)。
 */
import { transformCoord, type LatLng } from '@/utils/coordTransform';
import type { LocationBlockData } from '@/types/protocol';

export type StaticMapProvider = 'tencent' | 'amap';

export type BuildStaticMapUrlOptions = {
  provider?: StaticMapProvider;
  key?: string;
  zoom?: number;
  width?: number;
  height?: number;
  scale?: number;
};

type Provider = {
  coordType: string;
  build: (
    loc: LocationBlockData | Pick<LocationBlockData, 'lng' | 'lat'>,
    c: LatLng,
    opt: Required<Omit<BuildStaticMapUrlOptions, 'provider'>>
  ) => string;
};

/**
 * 支持的出图服务商
 * 每项声明 coordType(该家静态图要求的坐标系)与 build(loc, c, opt)
 * 百度静态图另有 ak 与 markerPositions 口径,本次未收录;新增时按同一签名补齐
 */
const PROVIDERS: Record<StaticMapProvider, Provider> = {
  /**
   * 腾讯位置服务 静态地图 v2
   * size 用 `宽*高`(最大 1024*1024),scale=2 取 Retina 清晰度,
   * markers 形如 `size:mid|color:red|lat,lng`,整段需转义
   */
  tencent: {
    coordType: 'GCJ-02',
    build(_loc, c, opt) {
      const marker = encodeURIComponent(`size:mid|color:red|${c.lat},${c.lng}`);
      return (
        `https://apis.map.qq.com/ws/staticmap/v2/?center=${c.lat},${c.lng}` +
        `&zoom=${opt.zoom}&size=${opt.width}*${opt.height}&scale=${opt.scale}&markers=${marker}&key=${opt.key}`
      );
    },
  },
  /**
   * 高德 静态地图 v3
   * location 是 `lng,lat` 顺序(与腾讯的 `lat,lng` 相反,最易写错)
   * markers 格式为 `size,color,label:lng,lat`,**冒号不能省**:
   * 实测 `mid,,121.47,31.23`(无冒号)与 `121.47,31.23` 都被拒为
   * `{"info":"UNKNOWN_ERROR","infocode":"20003"}`,而 `mid,,:lng,lat`(标签留空但保留冒号)
   * 正常出图且针上不带字母;写成 `mid,,A:` 会把字母 A 画进针里,多站点会穿帮
   */
  amap: {
    coordType: 'GCJ-02',
    build(_loc, c, opt) {
      const marker = encodeURIComponent(`mid,,:${c.lng},${c.lat}`);
      return (
        `https://restapi.amap.com/v3/staticmap?location=${c.lng},${c.lat}` +
        `&zoom=${opt.zoom}&size=${opt.width}*${opt.height}&scale=${opt.scale}&markers=${marker}&key=${opt.key}`
      );
    },
  },
};

/**
 * 构造静态地图 URL
 * @param loc location block(需含 lng/lat,coordType 缺省按 GCJ-02)
 * @param opt { provider, key, zoom, width, height, scale }
 * @returns 服务商或 key 缺失时返回空串,交由卡片走本地兜底
 */
export function buildStaticMapUrl(
  loc: Pick<LocationBlockData, 'lng' | 'lat'> & { coordType?: string } | null | undefined,
  opt: BuildStaticMapUrlOptions = {}
): string {
  const { key = '', zoom = 14, width = 600, height = 300, scale = 2 } = opt;
  const provider = PROVIDERS[(opt.provider || 'tencent') as StaticMapProvider];
  const build = provider && provider.build;
  if (!build || !key || !loc || loc.lng == null || loc.lat == null) return '';
  const c = transformCoord(loc.lng, loc.lat, loc.coordType || 'GCJ-02', provider.coordType);
  return build(loc, c, { key, zoom, width, height, scale });
}
