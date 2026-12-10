/**
 * ThemedText —— 项目里所有文字的统一入口
 * ---------------------------------------------------------------------------
 * 相比 ThemedView,它多展示了三个很常用的技巧:
 * 1) 用联合类型给 props 限定“可选值白名单”(type 只能填那几种),写错了 IDE 直接报错;
 *    相当于把“一堆 class 名字”变成“一套类型安全 API”,对应 Vue 里的 props: { type: String }
 * 2) 函数参数解构 + 默认值(= 'default'),代替 Vue 的 withDefaults(defineProps<…>())
 * 3) styles[type] —— 用变量当 key 取样式对象。JSX 里没有动态 class,就是这种“查表”写法
 */
import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * `TextProps & {…}`:先继承原生 <Text> 的全部 props(numberOfLines、onPress…)
 * 再叠加自定义字段。type 后面跟的是一串字面量联合类型 —— 注意它不是 enum,
 * 在 TS 里直接用字符串字面量联合就够用了,运行时零开销。
 */
export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

/**
 * style 单独解出来是为了手动拼接到数组末尾(保证调用方能覆盖默认值)。
 * `...rest` 把剩下的所有原生 Text props 一次性打包,再用 {...rest} 展开透传 ——
 * 这就是 React 版的“$attrs 透传”,不用一个个重写 numberOfLines、accessible…
 */
export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  // 三个样式的叠加顺序:颜色 → 字号/行高(styles[type]) → 外部 style(优先级最高)。
  // styles[type] 能成立,是因为下面 StyleSheet 的 key 刚好和 type 的可选值一一对应。
  return <Text style={[{ color: theme[themeColor ?? 'text'] }, styles[type], style]} {...rest} />;
}

/**
 * StyleSheet.create 不是必须的(直接写对象也行),它的价值:
 * - 集中定义样式,组件内部 return 保持干净(类比 Vue 的 <style scoped>)
 * - 编译期校验字段名拼写 + 把样式对象冻结为常量,避免运行时被意外修改
 * - 关键区别:这里的 key 可以被 JS 变量索引(styles[type]),这在做“主题/变体”时非常好用
 */
const styles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: 48,
    fontWeight: 600,
    lineHeight: 52,
  },
  subtitle: {
    fontSize: 32,
    lineHeight: 44,
    fontWeight: 600,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    color: '#3c87f7',
  },
  code: {
    fontFamily: Fonts.mono,
    // Platform.select({ android: 700 }) ?? 500:按平台返不同值,选不到就是 undefined,
    // 再用 ?? 兜底。RN 里很多字体/阴影需要平台差异化处理,这是最常见的写法。
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
