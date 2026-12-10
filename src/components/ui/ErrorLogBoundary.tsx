/**
 * 【临时诊断用】全局错误边界
 * ---------------------------------------------------------------------------
 * 目的:原生 dev build 里 MarkdownBlock 表格渲染抛错但 Metro 终端 message 显示为空,
 * 这里用 componentDidCatch 把 error.message / error.stack / info.componentStack 完整打到
 * console,便于在 Metro 终端读到真实报错原文。定位并修复后应删除本组件及其引用。
 */
import { Component, type PropsWithChildren } from 'react';
import { StyleSheet, Text, View } from 'react-native';

/** class 组件的 state 要自己声明类型,作为第二个泛型传给 Component */
type State = { error: Error | null; componentStack?: string };

/**
 * ⭐ 全项目唯一的 class 组件 —— 因为 Error Boundary 目前只能用 class 实现。
 * 看到 `extends Component<Props, State>` 时不要慌,它的概念和函数组件一一对应:
 *   - `this.props` / `this.state`   ≡ 函数参数 / useState
 *   - `this.setState({…})`          ≡ setXxx({…})
 *   - `render()`                    ≡ 函数体的 return
 *   - 生命周期钩子                   ≡ useEffect
 * class 唯一多出来的价值是这两个静态/实例钩子:
 *   getDerivedStateFromError → 把错误写进 state(决定“渲染什么兜底 UI”)
 *   componentDidCatch        → 拿错误做副作用(上报/打日志)
 * 它们只能这么写,函数组件没有对应能力(社区靠 react-error-boundary 包封装)。
 */
export class ErrorLogBoundary extends Component<PropsWithChildren, State> {
  state: State = { error: null };

  /** 子树抛错时 React 先调它,把返回值合入 state → 触发一次重新渲染 */
  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  /** 再调它做副作用;info.componentStack 就是“哪条组件链上炸的”,排障关键字段 */
  componentDidCatch(error: Error, info: { componentStack: string }) {
    // 完整打印,避免终端截断丢失关键信息
    console.error('[ERR-BOUNDARY] name    =', error?.name);
    console.error('[ERR-BOUNDARY] message =', error?.message);
    console.error('[ERR-BOUNDARY] stack   =', error?.stack);
    console.error('[ERR-BOUNDARY] compStack =', info?.componentStack);
    this.setState({ componentStack: info?.componentStack });
  }

  render() {
    // 有错 → 渲染兜底 UI;注意“只能接管子树的渲染错误”,自己的错接不住
    if (this.state.error) {
      return (
        <View style={styles.box}>
          <Text style={styles.title}>渲染出错(诊断)</Text>
          {/* selectable 是 RN 特有属性:长按可以选中/复制文字,在 Web 上就是 user-select */}
          <Text style={styles.msg} selectable>
            {this.state.error.name}: {this.state.error.message}
          </Text>
        </View>
      );
    }
    // 无错 → 原封不动把子节点渲染出去。“包裹层组件”几乎都是这个套路
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  box: { flex: 1, padding: 24, backgroundColor: '#111', justifyContent: 'center' },
  title: { color: '#ff6b6b', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  msg: { color: '#eee', fontSize: 14, lineHeight: 20 },
});
