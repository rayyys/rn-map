/**
 * 原生版 Tab 导航(脚手架自带,本项目已改成单 Stack 不再使用,但写法值得看)
 * ---------------------------------------------------------------------------
 * 它与 app-tabs.web.tsx 是一对“平台后缀文件”:导入方只写 `./app-tabs`,
 * Metro 按平台选文件,所以业务代码里看不到任何 if (isWeb)。对比阶段 1 的 ThemedText,
 * 这里是另一种隔离思路:差异大到整套 DOM 结构都不同时,拆文件比拆分支好。
 *
 * 两个细节:
 * - `NativeTabs.Trigger.Label` 这种“组件挂在组件上”的写法叫**复合组件**,
 *   它在 React 里很常见(<FlatList.ListHeaderComponent>、<Radio.Group>)
 * - `require('…png')` 是 RN 的静态资源引入方式,不能用 import 变量路径,也不能用 CSS url()
 */
import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

export default function AppTabs() {
  // 这个文件只在原生端被选中,所以直接从 react-native 拿 hook,
  // 不用 `@/hooks/use-color-scheme` 那对平台后缀文件(那是为了 web 也能跑)。
  const scheme = useColorScheme();
  // 派生值:从 scheme 算出当前调色板对象,不存 state(阶段 3 反复强调的习惯)
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="explore">
        <NativeTabs.Trigger.Label>Explore</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/explore.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
