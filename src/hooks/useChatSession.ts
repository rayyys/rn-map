/**
 * 对话页状态机 Hook(React 版,替代 mapdemo2 chat/index.vue <script setup> 里的散装 ref)
 * ---------------------------------------------------------------------------
 * ⚠️ 核心迁移纪律(见方案文档 §5.2):mapdemo2 里大量「拿到响应式对象引用后直接改属性」
 * 的写法(assistantMsg.blocks = ...、mdBlock.content = partial、block.active = true),
 * React 的 useState 是浅比较,原样搬过去不会触发任何重渲染且不会报错,现象是
 * 「消息卡在思考态不出字」。这里所有更新都改写成「构造新数组/新对象替换外层数组
 * 对应下标那一项」的不可变形态。
 *
 * 另一个 Vue → React 的隐含差异:mapdemo2 里 `assistantMsg.status === 'stopped'` 是在
 * await 之后直接读「当前活的」响应式代理对象;React 里函数作用域捕获的是发起时刻的
 * 快照,不会随后续 setState 自动更新。改用 stoppedIdsRef(Set)同步记录被手动停止/
 * 会话复位的消息 id,await 之后查表判断,不依赖读取 state 快照。
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { sendChatMessage, DRILL_MODE } from '@/services/agentService';
import { useTypewriterStream, sleep } from '@/hooks/useTypewriterStream';
import { showToast } from '@/components/ui/Toast';
import type { ChatMessage, RenderBlock } from '@/types/protocol';

/** 全局历史时间锚点(默认与文档示例一致;日期选择器 mapdemo2 当前是注释停用状态,RN 侧同步不做) */
const DEFAULT_ANCHOR = '2025-12-31 23:59:59';

/** 交付模式文案(仅供欢迎态展示,实际行为由服务层常量决定) */
export const drillModeLabel =
  DRILL_MODE === 'inline'
    ? '单段 Markdown 一次性内联 · 下钻零请求'
    : '独立明细接口按需查询 · 下钻走异步';

/**
 * 活跃图表窗口维护:对话流中仅最新 3 条含图表的消息默认挂载活跃实例,
 * 更早的历史图表收起为「点击加载交互图表」占位卡片,按需激活防止内存暴涨。
 * 纯函数,输入 messages 数组返回新数组,不做原地变异。
 */
function pruneActiveCharts(list: ChatMessage[]): ChatMessage[] {
  const chartMsgs = list.filter(
    (m) => m.role === 'assistant' && m.blocks && m.blocks.some((b) => b.type === 'chart')
  );
  const recentIds = new Set(chartMsgs.slice(Math.max(0, chartMsgs.length - 3)).map((m) => m.id));
  return list.map((m) => {
    if (!m.blocks || !m.blocks.some((b) => b.type === 'chart')) return m;
    const isRecent = recentIds.has(m.id);
    return { ...m, blocks: m.blocks.map((b) => (b.type === 'chart' ? { ...b, active: isRecent } : b)) };
  });
}

export type UseChatSessionResult = {
  messages: ChatMessage[];
  inputText: string;
  setInputText: (v: string) => void;
  sending: boolean;
  anchorTime: string;
  /** 流式打字期间关闭跟随滚动动画,收尾与单次跳转仍带动画(见 index.vue 同名派生值注释) */
  scrollAnimated: boolean;
  /** 由页面注册一个 imperative 滚动到底部的回调(ScrollView ref.scrollToEnd) */
  registerScrollToBottom: (fn: () => void) => void;
  sendMessage: (text: string) => void;
  onChipSelect: (item: { label: string; prompt: string }) => void;
  onChartAsk: (prompt: string) => void;
  onChartActivate: (msgId: string, blockIndex: number) => void;
  onStop: (msgId: string) => void;
  onBackHome: () => void;
};

export function useChatSession(): UseChatSessionResult {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const anchorTime = DEFAULT_ANCHOR;

  const msgSeqRef = useRef(0);
  /** 会话序号:每次「返回首页」就地复位时 +1,在途请求据此判断自己是否已属于被丢弃的旧会话 */
  const sessionSeqRef = useRef(0);
  /** 已被手动停止/随会话复位丢弃的助手消息 id 集合,替代 Vue 直接读活对象 status 的写法 */
  const stoppedIdsRef = useRef(new Set<string>());

  const { typeMarkdown, stopTyping } = useTypewriterStream();

  const scrollAnimated = useMemo(() => !messages.some((m) => m.status === 'streaming'), [messages]);

  const scrollToBottomFnRef = useRef<(() => void) | null>(null);
  const registerScrollToBottom = useCallback((fn: () => void) => {
    scrollToBottomFnRef.current = fn;
  }, []);
  const scrollToBottom = useCallback(() => {
    // 等一帧让 setMessages 驱动的布局先落地,再滚动,对齐 mapdemo2 nextTick + 30ms 兜底的意图
    requestAnimationFrame(() => scrollToBottomFnRef.current?.());
  }, []);

  const genId = useCallback(() => {
    msgSeqRef.current += 1;
    return `m_${Date.now()}_${msgSeqRef.current}`;
  }, []);

  const patchMessage = useCallback((msgId: string, patch: (m: ChatMessage) => ChatMessage) => {
    setMessages((prev) => prev.map((m) => (m.id !== msgId ? m : patch(m))));
  }, []);

  /** 单条助手消息输出完成:淡入 chart/location/actions 并维护活跃图表窗口 */
  const finishAssistantMessage = useCallback(
    (msgId: string, session: number) => {
      if (session !== sessionSeqRef.current) return;
      if (stoppedIdsRef.current.has(msgId)) return;
      setMessages((prev) =>
        pruneActiveCharts(
          prev.map((m) =>
            m.id !== msgId
              ? m
              : { ...m, status: 'done', blocks: (m.blocks || []).map((b) => (b.type !== 'markdown' ? { ...b, visible: true } : b)) }
          )
        )
      );
      setSending(false);
      scrollToBottom();
    },
    [scrollToBottom]
  );

  /**
   * 发送消息完整闭环:
   * 用户消息 → 思考态占位(约 600ms)→ 请求 Mock Agent → Markdown 流式打字机 → 平滑挂载图表/地图/胶囊
   */
  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = (rawText || '').trim();
      if (!text || sending) return;
      const session = sessionSeqRef.current;
      setSending(true);
      setInputText('');

      // 1. 插入用户消息与助手思考态占位
      const userMsgId = genId();
      const assistantMsgId = genId();
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', text },
        { id: assistantMsgId, role: 'assistant', status: 'thinking', anchorTime, blocks: [] },
      ]);
      scrollToBottom();

      // 2. 思考态 ~600ms,同时并行请求
      const [res] = await Promise.all([sendChatMessage({ text, anchorTime }), sleep(600)]);

      // 用户在等待期间已手动停止思考,或已返回首页(会话已复位):丢弃本次响应
      if (session !== sessionSeqRef.current) return;
      if (stoppedIdsRef.current.has(assistantMsgId)) {
        setSending(false);
        return;
      }

      // 3. 组装 blocks:markdown 进入流式,其余区块待完成后淡入
      const blocks: RenderBlock[] = res.blocks.map((b) => {
        if (b.type === 'markdown') {
          return { ...b, full: b.content, content: '', visible: true };
        }
        return { ...b, visible: false, active: false };
      });
      patchMessage(assistantMsgId, (m) => ({ ...m, status: 'streaming', blocks }));

      // 4. 打字机逐字输出 Markdown,完成后触发其余区块渲染
      const mdBlock = blocks.find((b) => b.type === 'markdown');
      let lastScrollTs = 0;
      if (mdBlock) {
        typeMarkdown(mdBlock.full as string, {
          interval: 30,
          onChunk: (partial) => {
            // 停止/会话复位后打字机的残留帧不再回写,避免覆盖已展示的中止态
            if (session !== sessionSeqRef.current || stoppedIdsRef.current.has(assistantMsgId)) return;
            patchMessage(assistantMsgId, (m) => ({
              ...m,
              blocks: (m.blocks || []).map((b) => (b.type === 'markdown' ? { ...b, content: partial } : b)),
            }));
            const now = Date.now();
            if (now - lastScrollTs > 200) {
              lastScrollTs = now;
              scrollToBottom();
            }
          },
          onDone: () => finishAssistantMessage(assistantMsgId, session),
        });
      } else {
        finishAssistantMessage(assistantMsgId, session);
      }
    },
    [
      anchorTime,
      finishAssistantMessage,
      genId,
      patchMessage,
      scrollToBottom,
      sending,
      typeMarkdown,
    ]
  );

  /** 快捷胶囊点击 */
  const onChipSelect = useCallback(
    (item: { label: string; prompt: string }) => {
      if (item && item.prompt) void sendMessage(item.prompt);
    },
    [sendMessage]
  );

  /** 图表内「让 Agent 解读当前数据」追问 */
  const onChartAsk = useCallback((prompt: string) => void sendMessage(prompt), [sendMessage]);

  /** 占位图表手动激活(仅当消息位于活跃窗口外时出现) */
  const onChartActivate = useCallback(
    (msgId: string, blockIndex: number) => {
      patchMessage(msgId, (m) => ({
        ...m,
        blocks: (m.blocks || []).map((b, i) => (i === blockIndex ? { ...b, active: true } : b)),
      }));
    },
    [patchMessage]
  );

  /**
   * 用户手动停止思考/生成:
   * - thinking 阶段:立即终止,消息展示为「思考已手动停止」
   * - streaming 阶段:停止打字机,保留已流出的文本,后续区块不再渲染
   * 停止后重置发送锁,允许继续提问
   */
  const onStop = useCallback(
    (msgId: string) => {
      let currentStatus: ChatMessage['status'];
      setMessages((prev) => {
        const target = prev.find((m) => m.id === msgId);
        currentStatus = target?.status;
        return prev;
      });
      if (currentStatus !== 'thinking' && currentStatus !== 'streaming') return;
      stopTyping();
      stoppedIdsRef.current.add(msgId);
      patchMessage(msgId, (m) => ({ ...m, interrupted: true, status: 'stopped' }));
      setSending(false);
      setMessages((prev) => pruneActiveCharts(prev));
    },
    [patchMessage, stopTyping]
  );

  /**
   * 返回首页:本项目同样没有可跳的第二页(单页工程),不做 router.replace('/') 之类的空跳转,
   * 就地复位:中断在途输出 → 会话序号 +1 → 清空消息(卡片随之卸载销毁)→ 回到欢迎态。
   */
  const onBackHome = useCallback(() => {
    if (messages.length === 0) {
      showToast('已在首页');
      return;
    }
    stopTyping();
    // 标记未完成消息为 stopped,使 sendMessage 里迟到的响应命中丢弃分支
    setMessages((prev) =>
      prev.map((m) => {
        if (m.role === 'assistant' && (m.status === 'thinking' || m.status === 'streaming')) {
          stoppedIdsRef.current.add(m.id);
          return { ...m, interrupted: true, status: 'stopped' };
        }
        return m;
      })
    );
    sessionSeqRef.current += 1;
    setMessages([]);
    setInputText('');
    setSending(false);
  }, [messages.length, stopTyping]);

  return {
    messages,
    inputText,
    setInputText,
    sending,
    anchorTime,
    scrollAnimated,
    registerScrollToBottom,
    sendMessage,
    onChipSelect,
    onChartAsk,
    onChartActivate,
    onStop,
    onBackHome,
  };
}
