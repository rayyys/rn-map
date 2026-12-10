/**
 * 本地 Mock 数据源
 * 严格遵循规格文档第 4 节的前后端消息流 JSON 契约:
 * - chart block: 大类汇总/多级明细/多折线趋势
 * - location block: 站点坐标(GCJ-02)与后端下发的静态地图 URL
 * 所有 Mock 数据与未来真实后端共用同一套协议结构。
 *
 * 迁移说明:与 mapdemo2/src/mock/demoData.js 数据一字不差,仅补类型注解。
 */
import { buildStaticMapUrl } from '@/utils/staticMapUrl';
import { AMAP_KEY } from '@/utils/mapLauncher';
import type { ChartBlockData, LocationBlockData } from '@/types/protocol';

type DrillDetailMap = Record<string, Record<number, ChartBlockData>>;

/** 历史订单大类汇总(第 0 层),类目 A/B 支持下钻 */
export const orderSummaryChart: ChartBlockData = {
  type: 'chart',
  chartId: 'chart_order_summary_01',
  chartType: 'bar',
  title: '各业务大类订单量分布',
  unit: '单',
  level: 0,
  drillable: true,
  xAxis: ['类别A', '类别B', '类别C'],
  series: [
    {
      name: '订单量',
      data: [
        { id: 'cat_a', name: '类别A', value: 1280, hasChildren: true },
        { id: 'cat_b', name: '类别B', value: 960, hasChildren: true },
        { id: 'cat_c', name: '类别C', value: 590, hasChildren: false },
      ],
    },
  ],
};

/** 图表下钻明细树:parentId -> targetLevel -> 明细 chart block */
export const drillDownDetailMap: DrillDetailMap = {
  cat_a: {
    1: {
      type: 'chart',
      chartId: 'chart_order_summary_01',
      chartType: 'bar',
      title: '类别A · 子类订单量明细',
      unit: '单',
      level: 1,
      drillable: true,
      xAxis: ['家电数码', '服饰鞋包', '食品生鲜'],
      series: [
        {
          name: '订单量',
          data: [
            { id: 'cat_a_1', name: '家电数码', value: 520, hasChildren: true },
            { id: 'cat_a_2', name: '服饰鞋包', value: 430, hasChildren: true },
            { id: 'cat_a_3', name: '食品生鲜', value: 330, hasChildren: false },
          ],
        },
      ],
    },
    2: {
      type: 'chart',
      chartId: 'chart_order_summary_01',
      chartType: 'bar',
      title: '类别A · 细分品类订单明细',
      unit: '单',
      level: 2,
      drillable: false,
      xAxis: ['手机', '电脑', '平板'],
      series: [
        {
          name: '订单量',
          data: [
            { id: 'cat_a_1_1', name: '手机', value: 300, hasChildren: false },
            { id: 'cat_a_1_2', name: '电脑', value: 140, hasChildren: false },
            { id: 'cat_a_1_3', name: '平板', value: 80, hasChildren: false },
          ],
        },
      ],
    },
  },
  cat_a_1: {
    2: {
      type: 'chart',
      chartId: 'chart_order_summary_01',
      chartType: 'bar',
      title: '家电数码 · 品牌订单明细',
      unit: '单',
      level: 2,
      drillable: false,
      xAxis: ['手机', '电脑', '平板'],
      series: [
        {
          name: '订单量',
          data: [
            { id: 'cat_a_1_1', name: '手机', value: 300, hasChildren: false },
            { id: 'cat_a_1_2', name: '电脑', value: 140, hasChildren: false },
            { id: 'cat_a_1_3', name: '平板', value: 80, hasChildren: false },
          ],
        },
      ],
    },
  },
  cat_a_2: {
    2: {
      type: 'chart',
      chartId: 'chart_order_summary_01',
      chartType: 'bar',
      title: '服饰鞋包 · 品类订单明细',
      unit: '单',
      level: 2,
      drillable: false,
      xAxis: ['男装', '女装'],
      series: [
        {
          name: '订单量',
          data: [
            { id: 'cat_a_2_1', name: '男装', value: 210, hasChildren: false },
            { id: 'cat_a_2_2', name: '女装', value: 220, hasChildren: false },
          ],
        },
      ],
    },
  },
  cat_b: {
    1: {
      type: 'chart',
      chartId: 'chart_order_summary_01',
      chartType: 'bar',
      title: '类别B · 子类订单量明细',
      unit: '单',
      level: 1,
      drillable: true,
      xAxis: ['家居日用', '个护美妆', '图书文娱'],
      series: [
        {
          name: '订单量',
          data: [
            { id: 'cat_b_1', name: '家居日用', value: 400, hasChildren: true },
            { id: 'cat_b_2', name: '个护美妆', value: 320, hasChildren: false },
            { id: 'cat_b_3', name: '图书文娱', value: 240, hasChildren: false },
          ],
        },
      ],
    },
  },
  cat_b_1: {
    2: {
      type: 'chart',
      chartId: 'chart_order_summary_01',
      chartType: 'bar',
      title: '家居日用 · 品类订单明细',
      unit: '单',
      level: 2,
      drillable: false,
      xAxis: ['收纳整理', '清洁用品'],
      series: [
        {
          name: '订单量',
          data: [
            { id: 'cat_b_1_1', name: '收纳整理', value: 180, hasChildren: false },
            { id: 'cat_b_1_2', name: '清洁用品', value: 220, hasChildren: false },
          ],
        },
      ],
    },
  },
};

/**
 * ============================================================================
 * 大区三层下钻场景(DRILL_MODE 开关用于对比两种交付方式,数据只有本处一份)
 * - 第 0 层 大区 / 第 1 层 城市 / 第 2 层 渠道,每层最多 5 柱
 * - regionDrillDetails 是「扁平明细数组」:每条靠 parentId + level 定位,
 *   与异步接口的 {parentId, targetLevel} 查询参数一一对应,也与
 *   单段 Markdown 内联协议(drilldown_inline_md_sample.md)一字不差,
 *   因此两种模式共用同一份数字,不会出现「子柱之和 ≠ 父柱」。
 * - 数字自洽校验:每层子项之和等于父柱值,五大区合计 3600
 * ============================================================================
 */

/** 大区订单汇总(第 0 层),华东/华南/华北 可下钻,西南/东北 为叶子 */
export const regionSummaryChart: ChartBlockData = {
  type: 'chart',
  role: 'chart',
  chartId: 'chart_region_order_01',
  chartType: 'bar',
  title: '各大区订单量分布',
  unit: '单',
  level: 0,
  parentId: null,
  drillable: true,
  xAxis: ['华东', '华南', '华北', '西南', '东北'],
  series: [
    {
      name: '订单量',
      data: [
        { id: 'r_east', name: '华东', value: 1280, hasChildren: true },
        { id: 'r_south', name: '华南', value: 960, hasChildren: true },
        { id: 'r_north', name: '华北', value: 720, hasChildren: true },
        { id: 'r_sw', name: '西南', value: 430, hasChildren: false },
        { id: 'r_ne', name: '东北', value: 210, hasChildren: false },
      ],
    },
  ],
};

/** 大区场景的扁平明细数组(3 条第 1 层 + 5 条第 2 层,共 8 块) */
export const regionDrillDetails: ChartBlockData[] = [
  {
    type: 'chart',
    role: 'drill-detail',
    chartId: 'chart_region_order_01',
    chartType: 'bar',
    title: '华东 · 重点城市订单明细',
    unit: '单',
    level: 1,
    parentId: 'r_east',
    drillable: true,
    xAxis: ['上海', '杭州', '南京', '苏州'],
    series: [
      {
        name: '订单量',
        data: [
          { id: 'r_east_sh', name: '上海', value: 520, hasChildren: true },
          { id: 'r_east_hz', name: '杭州', value: 380, hasChildren: true },
          { id: 'r_east_nj', name: '南京', value: 240, hasChildren: false },
          { id: 'r_east_sz', name: '苏州', value: 140, hasChildren: false },
        ],
      },
    ],
  },
  {
    type: 'chart',
    role: 'drill-detail',
    chartId: 'chart_region_order_01',
    chartType: 'bar',
    title: '华南 · 重点城市订单明细',
    unit: '单',
    level: 1,
    parentId: 'r_south',
    drillable: true,
    xAxis: ['深圳', '广州', '东莞'],
    series: [
      {
        name: '订单量',
        data: [
          { id: 'r_south_sz', name: '深圳', value: 420, hasChildren: true },
          { id: 'r_south_gz', name: '广州', value: 350, hasChildren: true },
          { id: 'r_south_dg', name: '东莞', value: 190, hasChildren: false },
        ],
      },
    ],
  },
  {
    type: 'chart',
    role: 'drill-detail',
    chartId: 'chart_region_order_01',
    chartType: 'bar',
    title: '华北 · 重点城市订单明细',
    unit: '单',
    level: 1,
    parentId: 'r_north',
    drillable: true,
    xAxis: ['北京', '天津', '石家庄'],
    series: [
      {
        name: '订单量',
        data: [
          { id: 'r_north_bj', name: '北京', value: 400, hasChildren: true },
          { id: 'r_north_tj', name: '天津', value: 190, hasChildren: false },
          { id: 'r_north_sjz', name: '石家庄', value: 130, hasChildren: false },
        ],
      },
    ],
  },
  {
    type: 'chart',
    role: 'drill-detail',
    chartId: 'chart_region_order_01',
    chartType: 'bar',
    title: '上海 · 渠道订单明细',
    unit: '单',
    level: 2,
    parentId: 'r_east_sh',
    drillable: false,
    xAxis: ['直营门店', '经销商', '线上商城'],
    series: [
      {
        name: '订单量',
        data: [
          { id: 'r_east_sh_1', name: '直营门店', value: 230, hasChildren: false },
          { id: 'r_east_sh_2', name: '经销商', value: 180, hasChildren: false },
          { id: 'r_east_sh_3', name: '线上商城', value: 110, hasChildren: false },
        ],
      },
    ],
  },
  {
    type: 'chart',
    role: 'drill-detail',
    chartId: 'chart_region_order_01',
    chartType: 'bar',
    title: '杭州 · 渠道订单明细',
    unit: '单',
    level: 2,
    parentId: 'r_east_hz',
    drillable: false,
    xAxis: ['直营门店', '线上商城', '合伙人'],
    series: [
      {
        name: '订单量',
        data: [
          { id: 'r_east_hz_1', name: '直营门店', value: 160, hasChildren: false },
          { id: 'r_east_hz_2', name: '线上商城', value: 140, hasChildren: false },
          { id: 'r_east_hz_3', name: '合伙人', value: 80, hasChildren: false },
        ],
      },
    ],
  },
  {
    type: 'chart',
    role: 'drill-detail',
    chartId: 'chart_region_order_01',
    chartType: 'bar',
    title: '深圳 · 渠道订单明细',
    unit: '单',
    level: 2,
    parentId: 'r_south_sz',
    drillable: false,
    xAxis: ['直营门店', '线上商城', '经销商'],
    series: [
      {
        name: '订单量',
        data: [
          { id: 'r_south_sz_1', name: '直营门店', value: 200, hasChildren: false },
          { id: 'r_south_sz_2', name: '线上商城', value: 150, hasChildren: false },
          { id: 'r_south_sz_3', name: '经销商', value: 70, hasChildren: false },
        ],
      },
    ],
  },
  {
    type: 'chart',
    role: 'drill-detail',
    chartId: 'chart_region_order_01',
    chartType: 'bar',
    title: '广州 · 渠道订单明细',
    unit: '单',
    level: 2,
    parentId: 'r_south_gz',
    drillable: false,
    xAxis: ['直营门店', '经销商', '线上商城'],
    series: [
      {
        name: '订单量',
        data: [
          { id: 'r_south_gz_1', name: '直营门店', value: 150, hasChildren: false },
          { id: 'r_south_gz_2', name: '经销商', value: 120, hasChildren: false },
          { id: 'r_south_gz_3', name: '线上商城', value: 80, hasChildren: false },
        ],
      },
    ],
  },
  {
    type: 'chart',
    role: 'drill-detail',
    chartId: 'chart_region_order_01',
    chartType: 'bar',
    title: '北京 · 渠道订单明细',
    unit: '单',
    level: 2,
    parentId: 'r_north_bj',
    drillable: false,
    xAxis: ['直营门店', '经销商', '线上商城'],
    series: [
      {
        name: '订单量',
        data: [
          { id: 'r_north_bj_1', name: '直营门店', value: 210, hasChildren: false },
          { id: 'r_north_bj_2', name: '经销商', value: 120, hasChildren: false },
          { id: 'r_north_bj_3', name: '线上商城', value: 70, hasChildren: false },
        ],
      },
    ],
  },
];

/**
 * 由扁平明细数组派生「parentId -> targetLevel -> 明细块」查找表,
 * 供异步下钻接口复用同一份数据(手写两份必然出现数字不一致)
 */
export const regionDrillDetailMap: DrillDetailMap = regionDrillDetails.reduce<DrillDetailMap>(
  (acc, detail) => {
    const parentId = detail.parentId as string;
    if (!acc[parentId]) acc[parentId] = {};
    acc[parentId][detail.level] = detail;
    return acc;
  },
  {}
);

/** 多渠道订单趋势(3 条折线,7 天) */
export const trendChart: ChartBlockData = {
  type: 'chart',
  chartId: 'chart_trend_01',
  chartType: 'line',
  title: '多渠道订单趋势对比',
  unit: '单',
  level: 0,
  drillable: false,
  xAxis: ['12-25', '12-26', '12-27', '12-28', '12-29', '12-30', '12-31'],
  series: [
    { name: '渠道一', data: [120, 135, 128, 160, 175, 190, 210] },
    { name: '渠道二', data: [95, 102, 110, 108, 130, 142, 155] },
    { name: '渠道三', data: [60, 68, 72, 85, 80, 92, 105] },
  ],
};

/**
 * 演示数据覆盖的历史时间区间(起止直接取自趋势图 X 轴,改动 mock 日期无需另行同步)
 * 用途:约束对话页的锚定时间只能落在该区间内,对应「时间锚定策略」中
 * 「使其落在历史数据的最新时间段内」这条前提;区间外的锚点没有数据支撑。
 * 年份与 app/index.tsx 的 DEFAULT_ANCHOR 保持一致。
 */
const DATA_YEAR = '2025';
export const dataDateRange = {
  start: `${DATA_YEAR}-${trendChart.xAxis[0]}`,
  end: `${DATA_YEAR}-${trendChart.xAxis[trendChart.xAxis.length - 1]}`,
};

/** 大区下钻场景的 Markdown 摘要文本 */
export const regionMarkdown = [
  '### 各大区订单量分布',
  '截至演示基准时间,全国五大区累计下单 **3,600** 单,其中 **华东(1,280 单)** 占比 35.6% 居首:',
  '',
  '| 大区 | 订单量 | 占比 |',
  '| --- | --- | --- |',
  '| 华东 | 1280 | 35.6% |',
  '| 华南 | 960 | 26.7% |',
  '| 华北 | 720 | 20.0% |',
  '| 西南 | 430 | 11.9% |',
  '| 东北 | 210 | 5.8% |',
  '',
  '华东、华南、华北 支持点击柱体**逐级下钻**(大区 → 城市 → 渠道);西南、东北 为叶子节点,仅展示数值。',
].join('\n');

/**
 * 静态地图出图参数
 * 正式链路:后端 Agent 拿站点坐标调地图官方 WebServiceAPI 出图,把 URL 填进
 * location block 的 staticMapUrl,前端不持有 key、不参与出图。
 * Mock 复用同一套 URL 规则,目的是让「协议带图」与「协议无图走本地兜底」两条分支
 * 在 Demo 里都真能跑到,而不是永远只显示占位位图。
 * 出图服务商选型(已实测对比两家):
 *   高德 AMAP_KEY 连续六次请求全部出图,同参数体积只有腾讯的 1/5.2(224KB vs 1.17MB),
 *   且与 H5 降级链路(uri.amap.com)同一家;
 *   腾讯 TENCENT_KEY 权限已开但静态图日配额只有 1 次,第二次起返回 status 121
 *   (JSON 而非图片),<image> 会触发 @error 回退本地兜底底图。
 * 本地兜底底图就是用同一个高德 key 拉下来的真实出图样例,所以出图成功与回退
 * 两种情况下看到的地图风格一致。
 */
const STATIC_MAP_OPT = { provider: 'amap' as const, key: AMAP_KEY, zoom: 14, width: 600, height: 300, scale: 2 };

/** 站点原始信息(不含出图结果,coordType: GCJ-02) */
const SITES: Omit<LocationBlockData, 'type' | 'staticMapUrl' | 'markerInImage'>[] = [
  {
    siteId: 'site_001',
    name: '核心运营站点 A',
    address: '示例市示例区示例路 100 号',
    lat: 31.230416,
    lng: 121.473701,
    coordType: 'GCJ-02',
  },
  {
    siteId: 'site_002',
    name: '核心运营站点 B',
    address: '示例市示例区滨江大道 88 号',
    lat: 31.239706,
    lng: 121.499809,
    coordType: 'GCJ-02',
  },
];

/**
 * 站点信息(静态地图卡片数据)
 * markerInImage 必须与 URL 里的 markers 参数同步:URL 要求官方把钉画进图里,
 * 卡片就不应再叠一层 CSS 大头针,否则出现双钉;若某天改为前端叠加,
 * 同时去掉 URL 的 markers 并把此处置为 false。
 */
export const siteList: LocationBlockData[] = SITES.map((site) => {
  const staticMapUrl = buildStaticMapUrl(site, STATIC_MAP_OPT);
  return { type: 'location', ...site, staticMapUrl, markerInImage: !!staticMapUrl };
});

/** 订单汇总场景的 Markdown 摘要文本 */
export const summaryMarkdown = [
  '### 历史订单大类汇总',
  '以下为截至锚定时间的各业务大类订单统计,共 **2,830** 单:',
  '',
  '| 大类名称 | 订单量 | 占比 |',
  '| --- | --- | --- |',
  '| 类别A | 1280 | 45.2% |',
  '| 类别B | 960 | 33.9% |',
  '| 类别C | 590 | 20.9% |',
  '',
  '类别A、类别B 支持点击柱体**逐级下钻**查看子类与细分明细;类别C 为叶子节点,不再细分。',
].join('\n');

/** 多渠道趋势场景的 Markdown 分析文本 */
export const trendMarkdown = [
  '### 多渠道订单趋势分析',
  '近 7 日三大渠道订单整体呈**稳步上行**态势:',
  '',
  '- **渠道一**由 120 单增至 210 单,累计增长 75%,增长动能最强;',
  '- **渠道二**由 95 单增至 155 单,增长 63%,走势平稳;',
  '- **渠道三**由 60 单增至 105 单,增长 75%,但体量仍偏小。',
  '',
  '12-28 起三线同步抬升,推测与月末促销活动有关。',
].join('\n');

/** 站点场景的 Markdown 说明文本 */
export const siteMarkdown = [
  '### 核心运营站点',
  '已为你定位到 **核心运营站点 A**,该站点为当前区域内订单密度最高的运营节点,近 7 日日均履约 320 单。',
  '点击下方地图卡片可唤起外部地图应用进行导航。',
].join('\n');

/** 兜底引导文案 */
export const fallbackMarkdown = [
  '### 我可以帮你做什么',
  '我是演示用的数据助手,当前支持以下能力:',
  '',
  '- **订单汇总分析**:查询历史订单大类分布,支持图表下钻;',
  '- **趋势对比**:查看近 7 日各渠道订单变化曲线;',
  '- **站点导航**:查看运营站点位置并唤起外部地图导航。',
  '',
  '你可以点击下方胶囊按钮,或直接输入相关问题体验完整流程。',
].join('\n');
