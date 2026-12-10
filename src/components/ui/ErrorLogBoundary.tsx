/**
 * 【临时诊断用】全局错误边界
 * ---------------------------------------------------------------------------
 * 目的:原生 dev build 里 MarkdownBlock 表格渲染抛错但 Metro 终端 message 显示为空,
 * 这里用 componentDidCatch 把 error.message / error.stack / info.componentStack 完整打到
 * console,便于在 Metro 终端读到真实报错原文。定位并修复后应删除本组件及其引用。
 */
import { Component, type PropsWithChildren } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type State = { error: Error | null; componentStack?: string };

export class ErrorLogBoundary extends Component<PropsWithChildren, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack: string }) {
    // 完整打印,避免终端截断丢失关键信息
    console.error('[ERR-BOUNDARY] name    =', error?.name);
    console.error('[ERR-BOUNDARY] message =', error?.message);
    console.error('[ERR-BOUNDARY] stack   =', error?.stack);
    console.error('[ERR-BOUNDARY] compStack =', info?.componentStack);
    this.setState({ componentStack: info?.componentStack });
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.box}>
          <Text style={styles.title}>渲染出错(诊断)</Text>
          <Text style={styles.msg} selectable>
            {this.state.error.name}: {this.state.error.message}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  box: { flex: 1, padding: 24, backgroundColor: '#111', justifyContent: 'center' },
  title: { color: '#ff6b6b', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  msg: { color: '#eee', fontSize: 14, lineHeight: 20 },
});
