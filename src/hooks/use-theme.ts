/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 *
 * ⭐ 阶段 1 里几乎每个组件都调了它,但它只有 5 行 —— 这就是自定义 Hook 的价值:
 *   “把一句重复的逻辑包成一个名字”,而不是“把一大块业务包进去”。
 *   对比 hooks/use-color-scheme*:那一对解决的是“同一 API 在不同平台有不同实现”,
 *   本文件解决的是“把 scheme 翻译成调色板对象”—— hook 可以任意套娃组合。
 */

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function useTheme() {
  const scheme = useColorScheme();
  // 注意这个三元:scheme 可能是 null(系统未给出时),所以不能直接写 Colors[scheme]
  const theme = scheme === 'dark' ? 'dark' : 'light';

  // 返回一个普通对象 → 调用方就能写 theme.text / theme.background。
  // 它不是 state,也不会“订阅”什么;重渲染时机由里面的 useColorScheme 决定。
  return Colors[theme];
}
