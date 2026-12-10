/**
 * ECharts 适配层(React Native 版,对应 mapdemo2/src/components/chart/EChartWrapper.vue)
 * ---------------------------------------------------------------------------
 * mapdemo2 是双通道(H5/小程序 uni-echarts + App 端 renderjs 直渲染 + plus.storage 信箱桥接点击),
 * RN 侧统一压平为单通道:@wuba/react-native-echarts 的 SvgChart + echarts/core 按需注册,
 * 点击事件由 chart.on('click') 原生接管(原理与 mapdemo2 的 App 端 renderjs 直渲染一致,
 * 不存在跨线程桥接问题,故 clickMailbox.js 那套信箱机制在 RN 侧没有对应产物,不需要迁移)。
 *
 * 保留的硬约束(见 mapdemo2 spec §6.4 / 方案文档 Phase 5):
 * - option 由父组件(DrillChartCard)整体替换引用触发 setOption(notMerge: true),
 *   避免层级切换时坐标轴/数据残留
 * - 禁用函数型配置(fomatter 回调)在 RN 侧不是硬性限制(echarts option 不跨线程序列化),
 *   但 mapdemo2 已经全部改为静态数据项,这里不需要额外放宽,保持一致的 option 生成逻辑即可
 *
 * ⭐ 阶段 4 必读理由:这是“用 useEffect 接管第三方命令式实例”的标准范本。
 *   ECharts 是“创建 → setOption → dispose”的命令式 API,React 是声明式的,
 *   两边接起来只靠一个东西:把实例存在 ref 里,把创建/销毁绑到 effect 的进/出上。
 */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
// 必须从 svgChart 子路径单独引入,不能从包名根入口引入:
// 根入口 lib/module/index.js 会同时 import './skia/skiaChart',连带要求安装
// @shopify/react-native-skia(可选 peerDependency,本项目不需要 Skia 渲染器),
// Metro 会把两个渲染器都打进包导致找不到依赖报错,见官方 README「Use only one of SvgChart or SkiaChart」
import SvgChart, { SVGRenderer } from '@wuba/react-native-echarts/svgChart';
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';

// 注册按需模块(全局仅需注册一次,模块顶层执行,重复 import 无副作用)
echarts.use([
  TitleComponent,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  DataZoomComponent,
  BarChart,
  LineChart,
  SVGRenderer,
]);

/** echarts click 事件回传给业务层的关键字段白名单(见 EChartWrapper.vue handleChartClick 注释:禁止整体序列化 params) */
export type ChartClickParams = {
  componentType?: string;
  seriesType?: string;
  seriesIndex?: number;
  dataIndex?: number;
  name?: string;
  value?: number | number[];
};

export type EChartCardProps = {
  /** echarts option(层级切换时由父组件替换引用以整体重设) */
  option: Record<string, unknown> | null;
  /** 图表高度(dp) */
  height: number;
  /** 加载态(下钻异步请求期间的局部 Loading 遮罩) */
  loading?: boolean;
  /** 点击数据项(柱体/折线数据点) */
  onItemClick?: (params: ChartClickParams) => void;
};

export function EChartCard({ option, height, loading = false, onItemClick }: EChartCardProps) {
  // SvgChart 的 ref 不是原生视图节点,而是库内部 useImperativeHandle 暴露的
  // { elm, dispatchEvents, getChartSize } 命令式句柄,官方 README Example 直接把它
  // 当 dom 传给 echarts.init(自定义 SVGRenderer 内部就是消费这个形状,不是真实 DOM)
  const chartRef = useRef<any>(null);
  /**
   * 关键坑:@wuba 的 getChartSize() 直接对 SvgChart 的 style.width/height 做 Number() 转换,
   * 传 '100%' 这类百分比字符串会得到 NaN,echarts 以 NaN 尺寸初始化 → 图表完全空白
   * (且原轮询里 `NaN < 2` 恒为 false,重试分支根本进不去,直接拿 NaN 去 init)。
   * 因此必须用 onLayout 量出宿主真实像素宽度,再以「数值」dp 同时传给 SvgChart 与 echarts.init。
   * ⭐ 注意这里的选型:宽度是要参与渲染的 → 用 useState(不 useState 界面不会更新)。
   */
  const [chartWidth, setChartWidth] = useState(0);

  /**
   * ⭐ 整个文件的核心。依赖数组 [option, height, chartWidth] 就是“重建时机”:
   *   三者任一变化 → 先跑上一次的 cleanup(dispose 旧实例)→ 再跑本次 body(init 新实例)。
   *   不需要自己写 watch,也不需手动调“更新”,声明依赖就够了 —— 这是 useEffect 最好用的地方。
   *   两个细节:
   *   1) 前置 guard 直接 `return undefined`:不满足条件就什么都不做,也别忘了返回无 cleanup
   *   2) 真正销毁放在 return 里,保证组件卸载时也能走到,不会泄露 WebGL/SVG 实例
   */
  useEffect(() => {
    if (!option || chartWidth <= 0 || height <= 0) return undefined;
    const dom = chartRef.current;
    if (!dom) return undefined;
    const chart = echarts.init(dom, undefined, {
      renderer: 'svg',
      width: chartWidth,
      height,
    });
    chart.setOption(option, { notMerge: true });
    // 库自己的事件系统 → 适配成 React 的回调 prop 往外报(注意用 onItemClick?.() 可选调用)
    chart.on('click', (params) => {
      console.log('[EChartCard] chart click', {
        componentType: params.componentType,
        seriesType: params.seriesType,
        seriesIndex: params.seriesIndex,
        dataIndex: params.dataIndex,
        name: params.name,
      });
      onItemClick?.(params as ChartClickParams);
    });
    // option 引用变化(层级切换)时整体重建实例,而不是原地 setOption,
    // 对齐 README Example 的 dispose+init 稳定重绘路径,避免触摸端高亮残留(同 mapdemo2 §6.4 结论)
    return () => {
      chart.dispose();
    };
    // 关掉“依赖数组必须写全”的 lint 规则:下面有意不把 onItemClick 列入依赖
    // (它每次渲染都是新函数,写进去会导致图表每次重渲染都重建一次)。
    // 真实项目里更安全的做法是用 ref 存最新回调,而不是长期靠注释压告警。
    // ❗ `eslint-disable-next-line` 只作用于**紧邻的下一行**,所以它必须贴着依赖数组写,
    //   上面这类解释性注释要放到它前面 —— 隔一行就会变成“无效指令 + 告警重现”。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [option, height, chartWidth]);

  return (
    // onLayout 是 RN 的“量尺寸”钩子:布局完成后回调真实像素宽高。
    // RN 里没有 CSS 的百分比可供 JS 读取,要拿尺寸只能靠它(相当于 Web 的 ResizeObserver)。
    <View style={[styles.wrapper, { height }]} onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}>
      {/* ⭐ “还没量到尺寸就不渲染图表,先给一个加载文案” —— 条件渲染做降级 UI,
          比先渲染一个空白再闪一下体验好。 */}
      {option && chartWidth > 0 ? (
        // SvgChart 的 ref 类型是 RefAttributes<any>(命令式句柄,非 HostComponent),
        // 与 echarts.init 的 dom 形参 HTMLElement 声明不一致但实际兼容(官方 README Example
        // 同样写法),因 any 已抹平差异,此处不需要 @ts-ignore/@ts-expect-error
        <SvgChart ref={chartRef} style={{ width: chartWidth, height }} />
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>图表数据加载中...</Text>
        </View>
      )}
      {/* loading 遮罩是“绝对定位盖在上面”,与前面的图表是兄弟节点。
          React 没有 v-show,控制显隐就是“画不画这个节点”,所以这里是 `{loading && …}`。 */}
      {loading && (
        <View style={styles.loadingMask}>
          <ActivityIndicator color="#4C6FFF" />
          <Text style={styles.loadingText}>正在加载明细...</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    position: 'relative',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#86909C',
  },
  loadingMask: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    zIndex: 2,
  },
  loadingText: {
    fontSize: 12,
    color: '#4E5969',
  },
});
