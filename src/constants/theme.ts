/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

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

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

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
