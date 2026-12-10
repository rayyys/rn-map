/**
 * 本地流式打字机控制器(React Hook 版)
 * 模拟真实大模型逐字输出:对 Markdown 文本按自适应步长分片定时追加,
 * 文本流式完成后通过回调触发同一条消息中 chart/location/actions 区块的平滑渲染。
 *
 * 迁移说明:与 mapdemo2/src/composables/useTypewriterStream.js 逻辑等价,
 * `ref(null)` → `useRef(null)`,`ref(false)` 若仅内部判断用 `useRef` 更轻,
 * 但 isTyping 需要驱动 UI(如「停止思考」按钮显隐),故用 useState。
 *
 * ⭐ 这是「自定义 Hook」的入门范本。Vue 的 composable 和 React 的 hook 很像,
 *   但有一个根本差异:普通函数每次重渲染都会重新执行,所以 hook 里返回的
 *   函数要用 useCallback 包起来,否则每次渲染都是一个新函数,
 *   传给子组件就会引发无谓重渲染(vue 的 function 没这个痛因为 ref 是稳定的)。
 */
import { useCallback, useRef, useState } from 'react';

/**
 * 打字机总帧数预算
 * 每帧会触发一次整篇 Markdown 重解析 + 渲染层节点重建,帧数恒定即渲染次数有上界;
 * 固定字数步长下总时长随文本长度线性增长(O(n²)),固定帧数则降为 O(n)。
 * 预算 70 帧对应原先 2~4 字/帧在 200 字左右文本下的实际帧数,短文本观感不变。
 */
const TARGET_FRAMES = 70;

/** 延迟工具 */
export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type TypeMarkdownOptions = {
  interval?: number;
  onChunk: (partial: string) => void;
  onDone: () => void;
};

export function useTypewriterStream() {
  /**
   * 打字机定时器句柄
   * ⭐ useRef 的关键语义:改 .current 不会触发重渲染,且同一个组件实例内
   *   它始终是同一个对象 —— 所以适合存“不属于界面、但要在多次渲染之间记住”的东西。
   *   为什么 timer 不用 useState? 因为 timer 变了不需要重画,用 state 只会白白重渲染。
   * `ReturnType<typeof setInterval>` 是 TS 写法:不手写 NodeJS.Timeout/number,
   *   自动适配 Web(RN)与 Node 两种环境下的不同类型。
   */
  const typingTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  /** 是否正在流式输出 —— 它要控制「停止思考」按钮显隐,所以必须是 state */
  const [isTyping, setIsTyping] = useState(false);

  /**
   * 停止打字机(页面卸载或用户中断时调用)
   * useCallback([]) = “这个函数的引用永远不变”,因为内部只用到 ref 和 setIsTyping,
   * 二者在 React 里本身就是稳定的,所以依赖数组为空是正确的。
   */
  const stopTyping = useCallback(() => {
    if (typingTimer.current) {
      clearInterval(typingTimer.current);
      typingTimer.current = null;
    }
    setIsTyping(false);
  }, []);

  /**
   * 启动打字机
   * @param fullText 完整 Markdown 文本
   * @param options.interval 每帧间隔(默认 30ms)
   * @param options.onChunk 每帧回调,返回当前已输出文本
   * @param options.onDone 输出完成回调
   */
  const typeMarkdown = useCallback(
    (fullText: string, options: TypeMarkdownOptions) => {
      // 函数参数里直接解构 + 默认值,等价于 Vue 里的 `const { interval = 30 } = options`
      const { interval = 30, onChunk, onDone } = options;
      stopTyping();
      if (!fullText) {
        onDone && onDone();
        return;
      }
      setIsTyping(true);
      // 步长由文本总长反推:≤ 约 210 字时 base=2,每帧追加 2~4 字(与原行为一致);
      // 更长的文本自动加大步长,把总帧数(即重解析次数)钉在 TARGET_FRAMES 附近
      const base = Math.max(2, Math.ceil(fullText.length / TARGET_FRAMES) - 1);
      let index = 0;
      typingTimer.current = setInterval(() => {
        // base + 0~2 的随机量保留逐字输出的不均匀感
        index = Math.min(fullText.length, index + base + Math.floor(Math.random() * 3));
        onChunk && onChunk(fullText.slice(0, index));
        if (index >= fullText.length) {
          stopTyping();
          onDone && onDone();
        }
      }, interval);
    },
    // 依赖数组写 [stopTyping] 是 React 的硬性规则(exhaustive-deps):
    // 函数体里用到的外部值变了,就要重建一个新函数。漏写会读到“旧的闭包值”,
    // 这就是所谓「陈旧闭包(stale closure)」bug 的主要来源。
    [stopTyping]
  );

  // 返回一个普通对象,调用方用解构取:`const { isTyping, typeMarkdown } = useTypewriterStream()`
  // 注意:每调一次 hook 就得到一个独立实例(自己的 ref/state),这才能多个组件各用各的。
  return { isTyping, typeMarkdown, stopTyping };
}
