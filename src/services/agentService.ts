/**
 * Agent 对话服务层
 * - USE_MOCK = true:本地关键词意图路由模拟 Agent
 * - USE_MOCK = false:调用真实后端接口(与 Mock 共用第 4 节 JSON 协议,一键切换)
 * - DRILL_MODE 控制下钻数据的交付方式:异步明细接口 / 单段 Markdown 全联内联
 * 所有请求统一注入全局历史时间锚点 anchorTime。
 *
 * 迁移说明(mapdemo2/src/services/agentService.js → 本文件):
 * - `uni.request` → `fetch` + AbortController 超时;这是 spec v2 §10 记录的
 *   「服务层无任何 try/catch」遗留风险,在 RN 侧一并补齐(见方案文档 Phase 2)
 * - 失败降级走 `showToast`(模块级单例,见 components/ui/Toast.tsx),不抛错给页面,
 *   保证 sendChatMessage/getChartDrillDownDetail 永远返回可渲染的结构
 * - 其余逻辑(routeIntent / flattenDetailMap / buildResponseBlocks / detailRegistry)
 *   与 mapdemo2 逐行等价,仅补类型注解
 */
import {
  orderSummaryChart,
  drillDownDetailMap,
  regionSummaryChart,
  regionDrillDetails,
  regionDrillDetailMap,
  regionMarkdown,
  trendChart,
  siteList,
  summaryMarkdown,
  trendMarkdown,
  siteMarkdown,
  fallbackMarkdown,
} from '@/mock/demoData';
import { normalizeBlocks, buildMarkdownPayload, type ParsedBlock } from '@/utils/markdownParser';
import { showToast } from '@/components/ui/Toast';
import type { ActionBlockData, AgentChatResponse, Block, ChartBlockData } from '@/types/protocol';

/** Mock 开关:联调真实后端时置为 false */
export const USE_MOCK = true;

/**
 * 下钻数据交付模式开关(演示用,改这一行即可 A/B 对照)
 * - 'async' :标准 blocks 协议 + getChartDrillDownDetail 明细接口,点哪层查哪层,首屏最小
 * - 'inline':后端把三层数据全量内联进单段 Markdown,normalizeBlocks 归并出 chart.details,
 *            DrillChartCard 检测到 details 后自动改用同步状态机 useChartDrillDown.inline.ts
 * 两种模式共用 demoData.ts 里同一份数据,差异只在交付方式。
 * 注意:内联模式仅对「可下钻的柱状图场景」生效,趋势/站点场景不受影响。
 */
export const DRILL_MODE = 'inline';

/** 真实后端接口基地址(USE_MOCK = false 时生效) */
const API_BASE = '/api';

/** 真实请求超时阈值(mapdemo2 原来没有任何超时保护,这里补齐) */
const REQUEST_TIMEOUT_MS = 10000;

/** 模拟网络延迟 */
function delay(ms = 400) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 生成消息 ID */
function genMessageId() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `msg_${stamp}_${Math.floor(Math.random() * 900 + 100)}`;
}

/** 带超时 + JSON 解析的 fetch 封装,失败统一抛错交由调用方 catch */
async function requestJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** 追问胶囊:订单场景 */
const summaryActions: ActionBlockData = {
  type: 'actions',
  items: [
    { label: '查看近7日多维度趋势', prompt: '展示近7日各渠道订单变化曲线' },
    { label: '导航到运营站点', prompt: '查看核心运营站点位置并导航' },
  ],
};

/** 追问胶囊:趋势场景 */
const trendActions: ActionBlockData = {
  type: 'actions',
  items: [
    { label: '查看订单大类汇总', prompt: '查看历史订单大类汇总' },
    { label: '核心站点在哪', prompt: '查看核心运营站点位置并导航' },
  ],
};

/** 追问胶囊:站点场景 */
const siteActions: ActionBlockData = {
  type: 'actions',
  items: [
    { label: '查看订单大类汇总', prompt: '查看历史订单大类汇总' },
    { label: '查看近7日趋势', prompt: '展示近7日各渠道订单变化曲线' },
  ],
};

/** 追问胶囊:大区下钻场景 */
const regionActions: ActionBlockData = {
  type: 'actions',
  items: [
    { label: '查看订单大类汇总', prompt: '查看历史订单大类汇总' },
    { label: '查看近7日趋势', prompt: '展示近7日各渠道订单变化曲线' },
  ],
};

/** 兜底场景:提供全部核心演示入口,避免演示冷场 */
const fallbackActions: ActionBlockData = {
  type: 'actions',
  items: [
    { label: '订单大类汇总', prompt: '查看历史订单大类汇总' },
    { label: '近7日趋势曲线', prompt: '展示近7日各渠道订单变化曲线' },
    { label: '站点位置与导航', prompt: '查看核心运营站点位置并导航' },
    { label: '站点B在哪', prompt: '查看核心运营站点B位置' },
  ],
};

/** 复制 block 并附加元信息 */
function cloneBlock<T>(block: T): T {
  return JSON.parse(JSON.stringify(block)) as T;
}

/**
 * 把「parentId -> targetLevel -> 明细块」嵌套表摊平成内联协议所需的明细数组
 * 用于订单大类场景复用已有 mock,避免为了内联模式再手写第二份数字
 */
function flattenDetailMap(detailMap: Record<string, Record<number, ChartBlockData>>): ParsedBlock[] {
  const list: ParsedBlock[] = [];
  Object.keys(detailMap).forEach((parentId) => {
    const levelMap = detailMap[parentId];
    Object.keys(levelMap).forEach((level) => {
      list.push({
        ...cloneBlock(levelMap[Number(level)]),
        role: 'drill-detail',
        parentId,
        level: Number(level),
        type: 'drill-detail',
      });
    });
  });
  return list;
}

type RoutedResult = {
  // 内联模式下会混排「一段 buildMarkdownPayload 产出的纯文本」与标准 Block 对象,
  // 与 normalizeBlocks 对「数组里直接夹一段 Markdown 字符串」的处理约定一致
  blocks: (Block | ParsedBlock | string)[] | string;
  actions?: ActionBlockData;
};

/**
 * 本地关键词意图路由(仅 USE_MOCK)
 * @param text 用户输入
 * @returns blocks 可以是标准数组,也可以是一段带围栏的 Markdown 字符串(内联模式)
 */
function routeIntent(text: string): RoutedResult {
  const t = (text || '').toLowerCase();

  // 站点 B 特指
  if (/站点\s*b/.test(t)) {
    const siteB = cloneBlock(siteList[1]);
    return {
      blocks: [
        { type: 'markdown',
          content: siteMarkdown
            .replace('核心运营站点 A', '核心运营站点 B')
            .replace('日均履约 320 单', '日均履约 260 单') },
        siteB,
      ],
      actions: siteActions,
    };
  }

  // 地图 / 位置 / 站点 / 导航 / 在哪
  if (/地图|位置|站点|导航|在哪|坐标|路线/.test(t)) {
    return {
      blocks: [
        { type: 'markdown', content: siteMarkdown },
        cloneBlock(siteList[0]),
      ],
      actions: siteActions,
    };
  }

  // 趋势 / 折线 / 曲线 / 渠道
  if (/趋势|折线|曲线|渠道|变化|环比/.test(t)) {
    return {
      blocks: [{ type: 'markdown', content: trendMarkdown }, cloneBlock(trendChart)],
      actions: trendActions,
    };
  }

  // 大区 / 区域 / 省份(三层下钻演示场景,必须排在「订单」分支之前,否则被 分布|订单 吞掉)
  if (/大区|区域|省份|华东|华南|华北/.test(t)) {
    if (DRILL_MODE === 'inline') {
      // 整段回答就是一段 Markdown:正文 + 主图块 + 全部明细块,无其它结构通道
      return {
        blocks: buildMarkdownPayload([regionSummaryChart, ...regionDrillDetails], regionMarkdown),
        actions: regionActions,
      };
    }
    return {
      blocks: [{ type: 'markdown', content: regionMarkdown }, cloneBlock(regionSummaryChart)],
      actions: regionActions,
    };
  }

  // 订单 / 汇总 / 柱状图 / 大类
  if (/订单|汇总|柱状|大类|占比|分布|统计/.test(t)) {
    if (DRILL_MODE === 'inline') {
      // 混合通道:图表数据走 Markdown 内容通道,地图卡片仍走结构通道
      return {
        blocks: [
          buildMarkdownPayload(
            [orderSummaryChart, ...flattenDetailMap(drillDownDetailMap)],
            summaryMarkdown
          ),
          cloneBlock(siteList[0]),
        ],
        actions: summaryActions,
      };
    }
    return {
      blocks: [
        { type: 'markdown', content: summaryMarkdown },
        cloneBlock(orderSummaryChart),
        cloneBlock(siteList[0]),
      ],
      actions: summaryActions,
    };
  }

  // 未命中兜底
  return { blocks: [{ type: 'markdown', content: fallbackMarkdown }], actions: fallbackActions };
}

/**
 * 归一 Agent 响应的 blocks:数组/单段 Markdown 都能吃,
 * 并把追问胶囊补回序列(胶囊在前端侧本就是常量,不依赖后端下发)
 */
function buildResponseBlocks(routed: RoutedResult): Block[] {
  const blocks = normalizeBlocks(routed.blocks);
  if (routed.actions && routed.actions.items && routed.actions.items.length) {
    blocks.push(cloneBlock(routed.actions));
  }
  return blocks;
}

/**
 * 发送对话消息
 * @param params.text 用户输入文本
 * @param params.anchorTime 全局历史时间锚点
 * @returns Agent 响应(messageId/role/anchorTime/blocks)
 */
export async function sendChatMessage({
  text,
  anchorTime,
}: {
  text: string;
  anchorTime: string;
}): Promise<AgentChatResponse> {
  if (!USE_MOCK) {
    // 真实后端:与 Mock 共用同一套 JSON 协议
    try {
      const data = await requestJSON<Partial<AgentChatResponse>>(`${API_BASE}/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, anchorTime }),
      });
      // 协议归一统一放在服务层出口,页面只认 blocks 数组
      return {
        messageId: data.messageId || genMessageId(),
        role: 'assistant',
        anchorTime: data.anchorTime || anchorTime,
        blocks: normalizeBlocks(data.blocks as Block[] | string | null | undefined),
      };
    } catch (e) {
      console.error('[agentService] sendChatMessage 请求失败:', e);
      showToast('网络异常,请稍后重试');
      // 降级为可读的空回复,不把异常抛给页面导致消息卡死在 thinking 态
      return {
        messageId: genMessageId(),
        role: 'assistant',
        anchorTime,
        blocks: [{ type: 'markdown', content: '抱歉,暂时无法连接服务器,请稍后重试。' }],
      };
    }
  }
  await delay(500);
  return {
    messageId: genMessageId(),
    role: 'assistant',
    anchorTime,
    blocks: buildResponseBlocks(routeIntent(text)),
  };
}

/**
 * 下钻明细总表:订单大类场景(手写嵌套表) + 大区场景(由扁平明细数组派生)
 * 仅 DRILL_MODE = 'async' 时才会被真正查询
 */
const detailRegistry: Record<string, Record<number, ChartBlockData>> = {
  ...drillDownDetailMap,
  ...regionDrillDetailMap,
};

/**
 * 图表下钻明细接口(不经过大模型推理,直接查业务明细)
 * @param params.chartId 当前图表唯一标识
 * @param params.parentId 被点击的大类/子类 id
 * @param params.targetLevel 目标层级
 * @param params.anchorTime 全局透传的历史基准时间
 * @returns 与 type:"chart" block 结构完全一致的下一级数据
 */
export async function getChartDrillDownDetail({
  chartId,
  parentId,
  targetLevel,
  anchorTime,
}: {
  chartId: string;
  parentId: string;
  targetLevel: number;
  anchorTime: string;
}): Promise<ChartBlockData> {
  if (!USE_MOCK) {
    const query = new URLSearchParams({ chartId, parentId, targetLevel: String(targetLevel), anchorTime });
    try {
      return await requestJSON<ChartBlockData>(`${API_BASE}/chart/drill-down?${query.toString()}`, {
        method: 'GET',
      });
    } catch (e) {
      console.error('[agentService] getChartDrillDownDetail 请求失败:', e);
      showToast('下钻数据加载失败,请稍后重试');
      // 返回一个可渲染的空明细结构,交由 useChartDrillDown 的兜底分支处理为叶子
      return buildEmptyDetail(chartId, targetLevel);
    }
  }
  // Mock:模拟 250ms 查询延迟
  await delay(250);
  const levelMap = detailRegistry[parentId];
  if (!levelMap || !levelMap[targetLevel]) {
    // 无明细时返回可提示的空结构(叶子节点本应被前端拦截,此处兜底)
    return buildEmptyDetail(chartId, targetLevel);
  }
  return cloneBlock(levelMap[targetLevel]);
}

function buildEmptyDetail(chartId: string, targetLevel: number): ChartBlockData {
  return {
    type: 'chart',
    chartId,
    chartType: 'bar',
    title: '暂无下级明细',
    unit: '单',
    level: targetLevel,
    drillable: false,
    xAxis: [],
    series: [{ name: '订单量', data: [] }],
  };
}
