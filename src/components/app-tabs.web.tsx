/**
 * Web 版底部/顶部 Tab 栏
 * ---------------------------------------------------------------------------
 * ⭐ 它和 app-tabs.tsx 是同一对“平台后缀文件”:导入方写 `./app-tabs`,
 *   Web 打包选这份,原生选那份。同一时间只需维护各自的实现,互不干扰。
 * 这份文件还展示了两个 RN 组件设计里很常见、但新手一看脸生的模式:
 *   1) `asChild`(又称 slot / clone-element 模式):库不再自己画 DOM,
 *      而是把状态与 ref 注到你传进去的组件里 —— React 版的 scoped slot
 *   2) 直接用 `props.children` 而不解构:当组件还要把其余 props 整体透传时更顺手
 */
import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { Pressable, useColorScheme, View, StyleSheet } from 'react-native';

import { Colors, MaxContentWidth, Spacing } from '@/constants/theme';

import { ExternalLink } from './external-link';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

export default function AppTabs() {
  return (
    <Tabs>
      {/* TabSlot = 路由内容出口(相当于 Vue 的 <router-view/> / <slot/> 出口) */}
      <TabSlot style={{ height: '100%' }} />
      {/* asChild 的含义:“TabList 不要自己渲染容器,把我里面的 CustomTabList 当容器”,
          库会把自己的 ref、状态、事件通过 props 注给 CustomTabList(见下面的 TabListProps)。
          这是 Radix/expo-router/很多 RN 组件库的通用设计,看懂它就能看懂一大类开源库源码。 */}
      <TabList asChild>
        <CustomTabList>
          {/* href 是声明式路由跳转,不是 <a>;对应 uni-app 的 navigator/uni.navigateTo */}
          <TabTrigger name="home" href="/" asChild>
            <TabButton>Home</TabButton>
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <TabButton>Explore</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

/**
 * TabTrigger 在 asChild 模式下会注入一组额外 props(isFocused/refs…),
 * 这里用 Omit + Pick 把它们拼成本组件真实接受的类型 ——
 * 这就是“自定义组件库接入点”的标准写法,学会改造型比学新 API 更耐用。
 */
type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'>;

export function TabButton({ children, isFocused, ...props }: TabButtonProps) {
  return (
    // isFocused 是库注入的“这个 Tab 是否正在展示”——
    // 注意下面的用法:选中态不靠额外 class,而是靠三元选不同的色名传给 ThemedView。
    <Pressable {...props} style={({ pressed }) => pressed && styles.pressed}>
      <ThemedView
        type={isFocused ? 'backgroundSelected' : 'backgroundElement'}
        style={styles.tabButtonView}>
        <ThemedText type="small" themeColor={isFocused ? 'text' : 'textSecondary'}>
          {/* children 放在这里 —— 就是上面 `<TabButton>Home</TabButton>` 中间写的东西 */}
          {children}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    // 为什么不解构 props? 因为要把整个 props(包括库注入的 ref/aria 字段)整体透传给 <View>。
    // 写 `{...props}` 比一个个手传不会漏字段,也不会因重命名而断掉。
    <View {...props} style={styles.tabListContainer}>
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        <ThemedText type="smallBold" style={styles.brandText}>
          Expo Starter
        </ThemedText>

        {/* ⭐ 把 children 放在任意位置 = 手写了一个“默认插槽”。
            上面 AppTabs 写在 <CustomTabList> 里的两个 TabTrigger 就会出现在这里。 */}
        {props.children}

        <ExternalLink href="https://docs.expo.dev" asChild>
          <Pressable style={styles.externalPressable}>
            <ThemedText type="link">Docs</ThemedText>
            <SymbolView
              tintColor={colors.text}
              name={{ ios: 'arrow.up.right.square', web: 'link' }}
              size={12}
            />
          </Pressable>
        </ExternalLink>
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.five,
    borderRadius: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
  },
  brandText: {
    marginRight: 'auto',
  },
  pressed: {
    opacity: 0.7,
  },
  tabButtonView: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
  },
  externalPressable: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one,
    marginLeft: Spacing.three,
  },
});
