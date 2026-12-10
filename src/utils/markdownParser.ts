/**
 * Markdown 混合解析 / 序列化工具(协议层)
 * 预留能力:当真实后端仅返回单段 Markdown 字符串时,
 * 优先提取约定好的自定义代码块 ```chart-json ... ``` 转为 chart block,
 * 其余文本保留为 markdown block,确保渲染层零改动。
 *
 * 下钻数据「一次性内联」约定(见 drilldown_inline_md_sample.md):
 * - 主图块与明细块共用 ```chart-json 围栏,靠块内 role 区分:
 *   role 缺省或 "chart" → 可见图表;role = "drill-detail" → 只作为下钻预置数据,不渲染
 * - 明细块靠 parentId + level 定位,归并后挂到前面最近的 chart block 的 details 上
 * - 明细块之间不得插入正文,否则会被切成多余的 markdown block
 *
 * 迁移说明:与 mapdemo2/src/utils/markdownParser.js 逻辑等价,仅补类型注解。
 * 解析产物的联合类型比最终渲染用的 Block 多一个中间态 'drill-detail'
 * (仅存在于 hoistDrillDetails 之前,不会出现在最终 blocks 里)。
 */
import type { Block, ChartBlockData } from '@/types/protocol';

/** 解析阶段的中间块类型:可见 chart 块 / 待归并的下钻明细块 / 普通 markdown 块 */
export type ParsedBlock =
  | Block
  | (Omit<ChartBlockData, 'type'> & { type: 'drill-detail' });

/** 提取 ```chart-json 代码块的正则 */
const CHART_JSON_RE = /```chart-json\s*([\s\S]*?)```/g;

/** 明细块 role 标识 */
const DRILL_DETAIL_ROLE = 'drill-detail';

/**
 * chart block 最小可用性校验:只查 chartType 不够,
 * 缺 xAxis / series 会让 DrillChartCard 的 stackTop 计算属性直接读到 undefined
 */
function isValidChartBlock(block: unknown): block is ChartBlockData {
  return !!(
    block &&
    typeof block === 'object' &&
    (block as ChartBlockData).chartType &&
    Array.isArray((block as ChartBlockData).xAxis) &&
    Array.isArray((block as ChartBlockData).series) &&
    (block as ChartBlockData).series.length > 0
  );
}

/**
 * 将单段 Markdown 解析为有序 blocks 数组
 * @param markdownText 后端返回的单段 Markdown
 * @returns blocks 数组(type 可能为 markdown/chart/drill-detail)
 */
export function extractBlocksFromMarkdown(markdownText: string | null | undefined): ParsedBlock[] {
  if (!markdownText || typeof markdownText !== 'string') {
    return [];
  }
  const blocks: ParsedBlock[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  CHART_JSON_RE.lastIndex = 0;
  while ((match = CHART_JSON_RE.exec(markdownText)) !== null) {
    // 代码块之前的普通文本
    const textBefore = markdownText.slice(lastIndex, match.index).trim();
    if (textBefore) {
      blocks.push({ type: 'markdown', content: textBefore });
    }
    // 尝试解析 chart-json 为 chart block
    try {
      const chartBlock = JSON.parse(match[1].trim()) as ChartBlockData;
      if (isValidChartBlock(chartBlock)) {
        // 注意:type 必须写在展开之后,否则会被块内自带的 type:"chart" 覆盖回可见图表
        const isDetail = chartBlock.role === DRILL_DETAIL_ROLE;
        blocks.push({ ...chartBlock, type: isDetail ? 'drill-detail' : 'chart' });
      } else {
        throw new Error('invalid chart block');
      }
    } catch {
      // 解析失败时降级为 markdown 展示原文,避免内容丢失
      blocks.push({ type: 'markdown', content: '```chart-json\n' + match[1].trim() + '\n```' });
    }
    lastIndex = match.index + match[0].length;
  }

  // 尾部剩余文本
  const restText = markdownText.slice(lastIndex).trim();
  if (restText) {
    blocks.push({ type: 'markdown', content: restText });
  }

  return blocks;
}

/**
 * 将 drill-detail 块从渲染序列中摘出,并入前面最近的一个 chart block 的 details 字段。
 * 采用「替换数组槽位」而非直接变异 host 对象,避免污染 mock 模块里的 chart 常量。
 * @param blocks 解析阶段产物(可能含 drill-detail 中间态)
 * @returns 仅含 markdown/chart 的渲染序列
 */
export function hoistDrillDetails(blocks: ParsedBlock[]): Block[] {
  const out: ParsedBlock[] = [];
  let hostIndex = -1;
  const list = blocks || [];
  list.forEach((block) => {
    if (!block) return;
    if (block.type === 'chart') {
      hostIndex = out.length;
      out.push(block);
    } else if (block.type === 'drill-detail') {
      if (hostIndex < 0) {
        // 明细块出现在任何主图之前:无宿主可挂,丢弃即可,不影响其余内容
        console.warn('[markdownParser] 丢弃无宿主的下钻明细块:', block.parentId);
        return;
      }
      const host = out[hostIndex] as ChartBlockData;
      if (!Array.isArray(host.details)) {
        out[hostIndex] = { ...host, details: [] };
      }
      // 明细块转存到主图 details 时,type 从中间态 'drill-detail' 归位为 'chart',
      // 与 mapdemo2 原逻辑一致(靠 role 字段保留 drill-detail 语义,type 只是解析期临时标记)
      (out[hostIndex] as ChartBlockData).details!.push({ ...block, type: 'chart' });
    } else {
      out.push(block);
    }
  });
  return out as Block[];
}

/**
 * 序列化方向(仅供 Mock 模拟后端拼接 payload / 协议文档使用):
 * 把主图块与明细块拼成一段带围栏的 Markdown 文本
 * @param blocks [主图块, ...明细块]
 * @param prose 围栏之前的正文 Markdown
 * @returns 单段 Markdown payload
 */
export function buildMarkdownPayload(blocks: ParsedBlock[], prose: string): string {
  // 页面运行期附加字段不属于后端协议,不能写回 payload
  const RUNTIME_KEYS = ['visible', 'active', 'full', 'details'];
  const fences = (blocks || [])
    .filter(Boolean)
    .map((block) => {
      const clean: Record<string, unknown> = {};
      Object.keys(block).forEach((key) => {
        if (RUNTIME_KEYS.indexOf(key) === -1) clean[key] = (block as Record<string, unknown>)[key];
      });
      if (!clean.role) clean.role = clean.parentId ? DRILL_DETAIL_ROLE : 'chart';
      return '```chart-json\n' + JSON.stringify(clean, null, 2) + '\n```';
    })
    .join('\n\n');
  const text = (prose || '').trim();
  return text ? text + '\n\n' + fences : fences;
}

/** 判断正文里是否内嵌了 chart-json 围栏(不用全局正则,避免 lastIndex 副作用) */
function hasChartFence(content: unknown): content is string {
  return typeof content === 'string' && content.indexOf('```chart-json') !== -1;
}

/**
 * 统一预处理入口:标准协议 blocks 直接透传;单段字符串走兼容解析。
 * 两种情况下都会展开 markdown 块内嵌的 chart-json 围栏并归并上钻明细,
 * 因此「结块数组 + 内联图表」混排也能工。
 * @param payload Agent 响应的 blocks 字段
 */
export function normalizeBlocks(
  payload: Block[] | ParsedBlock[] | (Block | ParsedBlock | string)[] | string | null | undefined
): Block[] {
  if (typeof payload === 'string') {
    return hoistDrillDetails(extractBlocksFromMarkdown(payload));
  }
  if (Array.isArray(payload)) {
    const expanded: ParsedBlock[] = [];
    payload.forEach((block) => {
      // 数组里直接夹一段 Markdown 字符串:视作正文块,同样展开其内嵌围栏
      const item: ParsedBlock =
        typeof block === 'string'
          ? ({ type: 'markdown', content: block } as ParsedBlock)
          : (block as ParsedBlock);
      if (item && item.type === 'markdown' && hasChartFence((item as { content?: string }).content)) {
        expanded.push(...extractBlocksFromMarkdown((item as { content: string }).content));
      } else {
        expanded.push(item);
      }
    });
    return hoistDrillDetails(expanded);
  }
  return [];
}
