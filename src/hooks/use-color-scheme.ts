/**
 * 默认(原生)实现:直接重导出 RN 自带的 useColorScheme。
 * ---------------------------------------------------------------------------
 * 它和同目录的 use-color-scheme.web.ts 是一对。业务代码一律写
 *   import { useColorScheme } from '@/hooks/use-color-scheme'
 * 不带后缀 —— 打包器按平台自己选文件,所以 use-theme.ts 根本不知道存在两份实现。
 * 这叫“平台后缀文件”,是 RN 项目隔离平台差异的首选做法(比到处写 if (Platform.OS…) 干净)。
 * 自己写跨端组件时,优先想能不能用这一招,而不是在一个文件里堆三元。
 */
export { useColorScheme } from 'react-native';
