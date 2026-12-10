/**
 * 全局 Toast(轻量版,对应 mapdemo2 的 uni.showToast({ icon: 'none' }))
 * ---------------------------------------------------------------------------
 * agentService.ts / mapLauncher.ts 都是纯逻辑文件,拿不到 React Context,
 * 因此这里用模块级单例:组件树挂一个 <ToastHost/>,内部逻辑直接调 showToast(),
 * 不依赖调用方注入(与 mapLauncher 的 ui 注入模式不同,ActionSheet 因为依赖
 * 原生交互栈必须由组件树里的 useActionSheet() 提供,Toast 只是普通 setState,
 * 可以走这种更轻的单例模式)。
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type ToastListener = (message: string) => void;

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
  const [message, setMessage] = useState('');

  useEffect(() => {
    activeListener = (msg) => setMessage(msg);
    return () => {
      activeListener = null;
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, []);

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
