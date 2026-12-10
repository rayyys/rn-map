/**
 * HintRow —— 一行“提示标题 + 代码片段”的小卡片
 * ---------------------------------------------------------------------------
 * 它示范的是 React 里最常见的“布局型小组件”写法:
 * - 组件之间嵌套就是直接写标签 `<ThemedText>`,不需要在 script 里 register 组件
 *   (导入了就能用,因为导入的就是一个普通函数)
 * - 子内容通过 children 传(本组件没用 children,而是用两个具名 props,
 *   这样能强制调用方只能填 title/hint —— 两种设计在 React 里都常见)
 */
import type { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { Spacing } from '@/constants/theme';

/**
 * 为什么 hint 的类型是 ReactNode 而不是 string?
 * ReactNode 可以是字符串、数字、JSX 元素、甚至数组 ——
 * 意味着调用方可以写 `<HintRow hint={<ThemedText type="code">a.tsx</ThemedText>} />`。
 * 这是 React 比“只能传 string”更灵活的地方(类似 Vue 的 Slot 可以接任意内容)。
 */
type HintRowProps = {
  title?: string;
  hint?: ReactNode;
};

/**
 * 默认值直接写在解构里(`title = 'Try editing'`),等价于 Vue 3 的:
 *   withDefaults(defineProps<Props>(), { title: 'Try editing' })
 * 注意:默认值只在调用方传 undefined / 不传时生效,传空字符串 "" 不会回到默认值。
 */
export function HintRow({ title = 'Try editing', hint = 'app/index.tsx' }: HintRowProps) {
  return (
    // style={styles.stepRow} 是“引用预先定义好的样式对象”;也可以写内联对象 style={{…}},
    // 但内联对象每次渲染都新建一份,开销略大,固定样式习惯上都放 StyleSheet。
    <View style={styles.stepRow}>
      {/* JSX 里的表达式一律用花括号包裹 —— {title} 就是插值,对应 Vue 的 {{ title }}。
          注意 React 只有一个花括号,并且里面可以放任意 JS(三元、map、&& 都可以)。 */}
      <ThemedText type="small">{title}</ThemedText>
      {/* 嵌套组件之间的布局依旧靠 flex: flexDirection 相当于 CSS 的 flex-direction,
          RN 默认就是 column(而 Web 默认 row),这点初学者很容易碰壁。 */}
      <ThemedView type="backgroundSelected" style={styles.codeSnippet}>
        {/* 子元素通过 props.children 传给组件(这里在 ThemedText 内部由 ...rest 交给 <Text>) */}
        <ThemedText themeColor="textSecondary">{hint}</ThemedText>
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  codeSnippet: {
    borderRadius: Spacing.two,
    paddingVertical: Spacing.half,
    paddingHorizontal: Spacing.two,
  },
});
