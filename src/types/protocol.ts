/**
 * 前后端混合消息流协议(第 4 节 JSON 契约)的共享类型定义
 * 与 mapdemo2/src/utils/markdownParser.js、src/mock/demoData.js、
 * src/services/agentService.js 的运行时结构一一对应,TS 侧新增,
 * mapdemo2(Vue3/JS)没有对应产物,迁移时以本文件为唯一真相源。
 *
 * 运行期注入字段(visible/full/active/details)禁止回写后端 payload,
 * 因此协议类型与页面渲染状态类型分开定义:
 * - XxxBlockData: 后端/Mock 下发的原始协议结构
 * - RenderBlock: 页面组装 blocks 时叠加运行期字段后的形态,仅在页面/hooks 内部流转
 *
 * ⭐ 阶段 4 的收获:这份文件不包含任何 React 语法,却是 React 项目写得动的地基 ——
 *   组件的 props、hook 的 state 全靠这里的类型描述。先把数据形状定下来,
 *   写组件时 IDE 就能自动补全与错判提醒(对应 Vue 项目里习惯写 JSDoc 或 interface)。
 */

/** 柱状图/折线图数据项:可下钻项带 id + hasChildren,纯数值项(折线 series.data)直接用 number */
export type ChartDataItem = {
  id: string;
  name: string;
  value: number;
  hasChildren: boolean;
};

export type ChartSeries = {
  name: string;
  /** 柱状图为 ChartDataItem[],折线图为 number[](与 xAxis 下标对齐) */
  data: (ChartDataItem | number)[];
};

export type ChartBlockData = {
  type: 'chart';
  /** 内联协议下用于区分「可见主图块」与「仅作为下钻预置数据的明细块」,异步协议下可不填 */
  role?: 'chart' | 'drill-detail';
  chartId: string;
  chartType: 'bar' | 'line';
  title: string;
  unit?: string;
  level: number;
  parentId?: string | null;
  drillable: boolean;
  xAxis: string[];
  series: ChartSeries[];
  /** hoistDrillDetails 归并后挂到主图 block 上,页面运行期字段,不属于后端协议 */
  details?: ChartBlockData[];
};

export type MarkdownBlockData = {
  type: 'markdown';
  content: string;
};

export type LocationBlockData = {
  type: 'location';
  siteId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  coordType: string;
  staticMapUrl?: string;
  /** 后端出图是否已把定位大头针画进图里;为 false/缺省时前端叠加 CSS 针展示 */
  markerInImage?: boolean;
};

export type ActionItem = {
  label: string;
  prompt: string;
};

export type ActionBlockData = {
  type: 'actions';
  items: ActionItem[];
};

/**
 * ⭐ 可判别联合类型(discriminated union)—— 整个项目类型设计的核心概念:
 * 每个块都有一个固定字面量的 `type` 字段,用 `|` 联合起来。
 * 它的威力在使用时体现:MessageItem 里写 `if (block.type === 'chart')`,
 * TS 会自动把 block 收窄成 ChartBlockData,于是能安全访问 chartId/series。
 * 没有这个设计,你就得处处写 `as` 断言(参考 MessageItem 里那几处)。
 * 这是 React + TS 项目里处理“多种卡片混排”的标准答案,Vue 里可用同样手法(但模板里拿不到收窄)。
 */
export type Block = MarkdownBlockData | ChartBlockData | LocationBlockData | ActionBlockData;

/**
 * 页面运行期给 block 追加的字段,禁止回写后端 payload(见 markdownParser.ts 的 RUNTIME_KEYS)
 * `Block & {…}` 交集:在协议字段之上再叠三个可选开关 ——
 * 这套“协议类型 + 渲染类型”分层的价值:接口改了只会在这一个文件里报类型错。
 */
export type RenderBlock = Block & {
  visible?: boolean;
  active?: boolean;
  /** markdown block 专用:打字机逐帧只改 content,full 保存原始全文 */
  full?: string;
};

/**
 * 单条消息:用户消息只有 text,助手消息有 status/blocks/anchorTime
 * ⭐ 注意它是一个“扁平的可选字段”类型,而不是 user/assistant 两个类型的 union ——
 * 好处是用起来简单,代价是 `msg.text` 在助手消息上也是合法的(编译器提醒不了你)。
 * 想练 TS 可以试着把它改写成 `{role:'user', text:string} | {role:'assistant', …}`
 * 然后看看哪些文件会开始报错 —— 一下就能体会到可判别联合类型的价值。
 */
export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  /** user 消息文本 */
  text?: string;
  /** assistant 消息状态机,详见 index.vue 对应逻辑 */
  status?: 'thinking' | 'streaming' | 'done' | 'stopped';
  /** 提问时刻快照的历史时间锚点,不消费响应里的 anchorTime */
  anchorTime?: string;
  blocks?: RenderBlock[];
  /** 用户手动停止思考/生成的标记 */
  interrupted?: boolean;
};

/** sendChatMessage 响应结构 */
export type AgentChatResponse = {
  messageId: string;
  role: 'assistant';
  anchorTime: string;
  blocks: Block[];
};
