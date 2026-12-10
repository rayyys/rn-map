/**
 * 同名文件的 web 版本 —— Metro 打包时遇到 `import from '@/hooks/use-color-scheme'`,
 * 在 Web 环境下会自动选这个 `.web.ts` 而不是 `.ts`。
 * 这就是 React Native 生态的“平台后缀文件”,相当于 uni-app 的 `#ifdef H5` 条件编译,
 * 但它是“整个文件换一份”,而不是在源码里挖分支 —— 平台差异大时这种形式干净得多。
 *
 * 为什么 web 需要自己写? RN 自带的 useColorScheme 在 Web 上不监听浏览器主题变化。
 */
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

/**
 * useSyncExternalStore 是 React 18 专门用来接“外部数据源”的内置 hook,
 * 三个参数:订阅函数 / 读当前值 / SSR 时的兜底值。
 * 重点看 subscribe:它 return 了一个取消订阅函数 —— React 会在组件卸载时自动调它。
 * 这是 React “所有订阅都必须对称回收”习惯的又一次体现(和 useEffect 的 cleanup 同一个思想)。
 */
function subscribe(onStoreChange: () => void) {
  const subscription = Appearance.addChangeListener(onStoreChange);
  return () => subscription.remove();
}

export function useColorScheme() {
  // Match the server's fallback during hydration before reading the browser's color scheme.
  return useSyncExternalStore(subscribe, Appearance.getColorScheme, () => 'light');
}
