/**
 * 全局 Toast(轻量版,对应 mapdemo2 的 uni.showToast({ icon: 'none' }))
 * ---------------------------------------------------------------------------
 * agentService.ts / mapLauncher.ts 都是纯逻辑文件,拿不到 React Context,
 * 因此这里用模块级单例:组件树挂一个 <ToastHost/>,内部逻辑直接调 showToast(),
 * 不依赖调用方注入(与 mapLauncher 的 ui 注入模式不同,ActionSheet 因为依赖
 * 原生交互栈必须由组件树里的 useActionSheet() 提供,Toast 只是普通 setState,
 * 可以走这种更轻的单例模式)。
 *
 * ⭐ 阶段 2 重看这里两个点:
 *   1) useEffect 的「返回值是清理函数」—— 组件卸载时 React 自动调它,用来对称地
 *      反注册/清定时器。Vue 里你写 onMounted/onUnmounted 两个钩子,React 里只写一个 effect。
 *   2) 「不渲染任何东西」就直接 `return null`,不需要 v-if,也不需要隐藏样式。
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type ToastListener = (message: string) => void;

/**
 * 模块级变量 = 全局单例(整个应用只有一份,因为 ES module 只会执行一次)。
 * 这个写法在 React 项目里很常见:用模块变量打通“组件树外”的命令式调用。
 */
let activeListener: ToastListener | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;

/** 命令式调用,任何模块可直接 import,不需要在 React 组件内 */
export function showToast(message: string, durationMs = 2000) {
  if (!activeListener) {
    console.warn('[Toast] <ToastHost> 尚未挂载,消息丢失:', message);
    return;
  }
  activeListener(message);
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    activeListener?.('');
    hideTimer = null;
  }, durationMs);
}

/**
 * 必须挂在应用根部(如 _layout.tsx 的 Stack/View 内),否则 showToast 无宿主可渲染。
 * 用 pointerEvents="none" 的浮层,不拦截下方点击。
 */
export function ToastHost() {
  // 唯一的状态就是一个字符串:空串 = 不显示。简单组件常常就这么一两个 state。
  const [message, setMessage] = useState('');

  /**
   * 依赖数组为空 [] → 只在挂载后执行一次。
   * 执行内容:把“如何渲染”注册到模块变量上,供树外的 showToast() 调用。
   * return 的函数 → 卸载时执行(反注册 + 清定时器),避免向已卸载组件 setState。
   * ❗ Vue 对照:onMounted(fn) + onUnmounted(fn) 两个钩子 ≡ React 一个 useEffect 的“前/后”。
   */
  useEffect(() => {
    activeListener = (msg) => setMessage(msg);
    return () => {
      activeListener = null;
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, []);

  // 早退渲染:无需展示时直接返回 null(比渲染一个 opacity:0 的节点更便宜)
  if (!message) return null;
  return (
    <View pointerEvents="none" style={styles.wrapper}>
      <View style={styles.bubble}>
        <Text style={styles.text}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 120,
    alignItems: 'center',
    zIndex: 9999,
  },
  bubble: {
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxWidth: '80%',
  },
  text: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
  },
});
