/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 *
 * ⭐ 阶段 4 要看的是“设计 token 怎么组织 + TS 怎么自动推导类型”。
 * RN 没有 CSS 变量/scoped 样式,所以颜色/间距/字体全部当普通 JS 常量导出,
 * 组件里 import 进来直接用 —— 不要觉得这比 CSS 退步了:它是纯 JS,因此可以做
 * 计算、平台选择、类型约束,这些是 CSS 变量做不到的。
 */

import '@/global.css';

import { Platform } from 'react-native';

/**
 * `as const` 是 TS 的“字面量类型断言”:不加它,TS 会把 text 推成 `string`;
 * 加了之后每个值都是自己的字面量类型('#000000' 这种),且对象变成只读。
 * 实际收益:下面那行 ThemeColor 能推导出来,以及误写 `Colors.light.text = 'x'` 会直接报错。
 */
export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
  },
} as const;

/**
 * ⭐ 全项目最漂亮的一行 TS:`keyof typeof Colors.light & keyof typeof Colors.dark`
 * - `typeof Colors.light` 拿到那个对象的类型,`keyof` 取出它的 key 联合类型
 * - 两个 `&`(交集)→ 只保留明暗两边**都有**的色名
 * - 结果:ThemedText/ThemedView 的 themeColor prop 只能填 'text' | 'background' | …,
 *   写错了 IDE 直接报红;以后新增一个色值,类型自动跟上,不用手改 union。
 * 这就是“类型从数据里推导”而不是“手写一份维护”的典型例子。
 */
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

/**
 * 间距刻度(token):用半/一/二/三这种“阶梯名”而不是具体数字,
 * 目的是让界面里出现的间距只能是这几个值之一 —— 和 SCSS 里的 $spacing-3 同思路。
 * 记住一个 RN 基础:这里全是 **dp 数值**,不是 px 字符串(RN 里没有单位概念)。
 */
export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

// 模块顶层就执行完的常量 —— 它们在任何组件之外算一次,所有页面共享。
// 这类“不依赖组件状态的固定值”就应该这么放,不要放进 useState/useMemo。
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

/**
 * mapdemo2 主色板(独立导出,不塞进 Colors.light/dark,避免与模板已有引用冲突)
 * 数值逐条核对自 mapdemo2/src/components/chat/MarkdownBlock.vue、
 * EmbeddedMapCard.vue 等文件的 SCSS 硬编码色值,详见方案文档 Phase 3
 */
export const BrandColors = {
  primary: '#4C6FFF',
  primaryDark: '#3B5BE8',
  primaryLight: '#6E85FF',
  primarySoft: '#F0F5FF',
  primaryBorder: '#C9D8FF',
  primaryActive: '#DCE5FF',
  leafBar: '#A9C4FF',
  markerRed: '#F53F3F',
  textPrimary: '#1D2129',
  textSecondary: '#86909C',
  textBody: '#363B45',
  textMuted: '#4E5969',
  bg: '#F5F7FA',
  card: '#ffffff',
  inputBg: '#F2F3F5',
  border: '#E3E6EA',
  chipBg: '#F0F5FF',
} as const;
