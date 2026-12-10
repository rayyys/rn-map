/**
 * 应用根布局(对应 mapdemo2 的 pages.json 单页 + navigationStyle: custom)
 * ---------------------------------------------------------------------------
 * 改造点(见方案文档 §0.2 / Phase 2 收尾):
 * - 由脚手架默认的 NativeTabs(index + explore 双 Tab)改为单 Stack,只保留 index 对话主页面,
 *   headerShown: false 模拟 uni-app 的 navigationStyle: custom(顶部栏在页面内自绘)
 * - 挂载 <ActionSheetProvider>(mapLauncher 的 ui.showActionSheet 依赖此 Context,
 *   见 utils/mapLauncher.ts 的 MapLauncherUI)
 * - 挂载 <ToastHost>(全局单例 Toast,agentService/mapLauncher 等纯逻辑文件通过
 *   showToast() 命令式调用,见 components/ui/Toast.tsx)
 * - explore.tsx 与本次复刻无关,不再注册路由(文件本身暂留仓库不影响打包,后续可删)
 *
 * ⭐ 阶段 4 看这里只为一件事:“全局能力靠 Provider 包层” ——
 *   React 没有 Vue 的 provide/inject 全局注册表,跨层级共享能力统一用 Context,
 *   而 Context 的使用方式就是把 <XxxProvider> 套在组件树外面。
 *   被包在内的任意深度组件都能调到它,外面(比如本文件下面导出的纯逻辑文件)调不到。
 */
import { ActionSheetProvider } from '@expo/react-native-action-sheet';
import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@/components/ui/Toast';
import { ErrorLogBoundary } from '@/components/ui/ErrorLogBoundary';

// 注意:不要调用 SplashScreen.preventAutoHideAsync()。
// 本工程无自定义字体/首屏异步加载需求,交给 Expo 在 App 挂载后自动隐藏启动页;
// 一旦 prevent 又无人 hideAsync,启动页会永远盖在最上层(只显示 app.json 的 name)。

export default function RootLayout() {
  // 这一叠嵌套就是“依赖关系图”:
  // SafeAreaProvider    → 供 useSafeAreaInsets()(刘海屏/底部尾条高度)
  // ActionSheetProvider → 供 useActionSheet(),mapLauncher 的“唤起地图”弹层依赖它
  // ErrorLogBoundary    → 下面整棵树渲染报错时,不会白屏,而是把错误打到 console
  // ToastHost           → 全局 Toast 的宿主,它靠模块单例工作,不需要包 Provider
  // 记一个顺序规则:需要读 Context 的组件,必须放在对应 Provider 的子级里。
  return (
    <SafeAreaProvider>
      <ActionSheetProvider>
        <View style={styles.root}>
          <ErrorLogBoundary>
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="index" />
            </Stack>
          </ErrorLogBoundary>
          <ToastHost />
        </View>
      </ActionSheetProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
