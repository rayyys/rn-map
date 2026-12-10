/**
 * Collapsible —— 可展开/收起的卡片,阶段 1 最值得逐个符号拆着看的文件
 * ---------------------------------------------------------------------------
 * 它把 React 最核心的三个概念一次串起来了:
 *   useState(自己的状态) + 条件渲染(状态变了界面就变) + children(插槽)
 * 对应 Vue 版本大致是:`const isOpen = ref(false)` + `v-if="isOpen"` + `<slot/>`。
 * 最大差别:React 里没有“响应式”，只有“setState → 整个函数重新跑一遍 → 重新生成 JSX”。
 */
import { SymbolView } from 'expo-symbols';
import { PropsWithChildren, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * `PropsWithChildren & { title: string }` —— 声明“本组件接受任意子内容 + 一个必填 title”。
 * PropsWithChildren 默认给 props 参加一个可选的 children,也可以写 PropsWithChildren<{title: string}>。
 * title 没加 `?`,所以调用方必须传,不传则 TS 编译报错 —— 这就是 React 的“必填 prop”。
 */
export function Collapsible({ children, title }: PropsWithChildren & { title: string }) {
  /**
   * useState 返回一个数组:当前值 + 修改它的函数(这里用解构拿到)。
   * ❗ setIsOpen 只是个 setter,真正的数据存在 React 内部,函数体执行完不会丢。
   * ❗ 千万不要写 isOpen = !isOpen —— 它是个 const,而且就算能赋值也不会触发重新渲染。
   * “点一下→setState→重跑函数→新的 isOpen 生成新的 JSX→界面变化”,这就是 React 的渲染循环。
   */
  const [isOpen, setIsOpen] = useState(false);
  const theme = useTheme();

  return (
    <ThemedView>
      {/* Pressable 是 RN 的“可点击容器”,相当于 <View> + @press。
          style 写成一个函数时,参数 pressed 告诉你此刻是否被按住 ——
          它就是 CSS :active 在 RN 里的替身(本项目里到处用这个手法)。 */}
      <Pressable
        style={({ pressed }) => [styles.heading, pressed && styles.pressedHeading]}
        // 函数式更新 `value => !value`:从“上一个值”推导新值。
        // 连续快速点击时比直接传 isOpen 更安全(不依赖当前闭包里那个旧 isOpen)。
        onPress={() => setIsOpen((value) => !value)}>
        <ThemedView type="backgroundElement" style={styles.button}>
          {/* 图标名按平台适配,是 Expo 封装好的跨端写法。
              下面这个 style 也值得留意:RN 的动画/位移不是 CSS 字符串,而是 transform
              数组套对象,这里用三元在两个值之间切,相当于 Vue 的 :style="{ transform: ... }" */}
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            size={14}
            weight="bold"
            tintColor={theme.text}
            style={{ transform: [{ rotate: isOpen ? '-90deg' : '90deg' }] }}
          />
        </ThemedView>

        <ThemedText type="small">{title}</ThemedText>
      </Pressable>
      {/* ⭐ 条件渲染的标准写法:`条件 && JSX`。false 时什么都不渲染。
          为什么不用 v-if?因为 JSX 里只能放表达式,而 `&&` / 三元就是表达式。
          展开时外面套 Animated.View + entering={FadeIn} 拿到进场动画(对应 Vue 的 <transition>)。 */}
      {isOpen && (
        <Animated.View entering={FadeIn.duration(200)}>
          <ThemedView type="backgroundElement" style={styles.content}>
            {/* children 就是 Vue 的 <slot/>:调用方写在标签里的内容会出现在这个位置 */}
            {children}
          </ThemedView>
        </Animated.View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  pressedHeading: {
    opacity: 0.7,
  },
  button: {
    width: Spacing.four,
    height: Spacing.four,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    marginTop: Spacing.three,
    borderRadius: Spacing.three,
    marginLeft: Spacing.four,
    padding: Spacing.four,
  },
});
