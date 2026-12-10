/**
 * ThemedView —— 一个「会自动跟随明暗模式换背景色」的 View
 * ---------------------------------------------------------------------------
 * 全项目最小的一个组件样本,先把 React 的基本形态看懂:
 * 1) 函数组件 = 一个「接收 props、返回 JSX」的普通函数。没有 class,也没有 Vue
 *    那种 template/script/style 三段式结构,模板(JSX)就直接写在 return 里。
 * 2) RN 没有 CSS 文件、没有选择器:样式就是一个普通 JS 对象,通过 style prop 传进去。
 * 3) 组件复用的思路和 Vue 一样:把「取色规则」这类重复逻辑收进一个组件,全站只改一处。
 */
import { View, type ViewProps } from 'react-native';

import { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * ViewProps 是 RN 官方给 <View> 定义的完整 props 类型(flex、onLayout、children……)。
 * `ViewProps & {…}` 是 TypeScript 的「交集类型」:继承原生 View 的全部 props,再加自己的字段。
 * 效果:<ThemedView onLayout={…} testID="x"> 这些原生 props 照样能用,不必手写一遍。
 * `?` 表示可选 —— React 的 props 默认都是可选的(必须有值的字段才不写 ?,或者在函数参数里给默认值)。
 * `@/` 是 tsconfig 里配的路径别名,等价于 src/,避免写 ../../../ 这种相对路径。
 */
export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  /** 要取主题色板里的哪个色值,取值范围由 ThemeColor 联合类型限定(见 constants/theme.ts 的 keyof 推导) */
  type?: ThemeColor;
};

export function ThemedView({ style, lightColor, darkColor, type, ...otherProps }: ThemedViewProps) {
  // Hook:以 use 开头的函数就是 Hook。这里读当前明暗模式;系统切换主题时,调用 Hook 的组件会自动重渲染。
  const theme = useTheme();

  // 注意:lightColor / darkColor 被解构出来却没有使用 —— 这是刻意写法,目的是把它们
  // 从 otherProps 里「摘掉」,防止透传给原生 <View> 引发未知属性警告。
  // 「解构 + rest」是 React 过滤/转发 props 的标准手法,比 Vue 里手动挑 $attrs 简洁。
  //
  // style={[默认值, 外部style]}:数组表示样式叠加,**数组中后面的优先级更高**,
  // 所以调用方传进来的 style 能覆盖这里的 backgroundColor(语义类似 Vue 的 :class 数组)。
  // `type ?? 'background'`:空值合并,没传 type 时兜底用背景色。
  return <View style={[{ backgroundColor: theme[type ?? 'background'] }, style]} {...otherProps} />;
}
