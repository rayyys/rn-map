/**
 * 带下钻能力的图表卡片容器(React Native 版,对应 mapdemo2/src/components/chart/DrillChartCard.vue)
 * - 顶部面包屑 + 返回按钮:点击任意层级秒级回退(命中前端缓存)
 * - 柱状图:点击可下钻柱体原地切换明细(hasChildren 视觉区分 + 叶子拦截)
 * - 折线图:点击数据点将各系列数值平铺在顶部固定摘要栏,规避移动端 Tooltip 手指遮挡
 * - 触摸端不保留按压态:关闭 axisPointer 与 emphasis(同 mapdemo2 §6.4 结论,与渲染库无关,换库同样成立)
 * - 下钻交付方式自适应:chart block 带 details 走同步状态机(数据已预置),否则走异步明细接口版
 * - 异步下钻请求期间的局部 Loading 遮罩由 EChartCard 内部承担,本组件只透传 loading
 * - 底部"让 Agent 解读当前数据"追问入口
 */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { EChartCard, type ChartClickParams } from '@/components/chart/EChartCard';
import { BrandColors } from '@/constants/theme';
import { useChartDrillDown } from '@/hooks/useChartDrillDown';
import { useChartDrillDownInline } from '@/hooks/useChartDrillDown.inline';
import { rp } from '@/utils/responsive';
import type { ChartBlockData, ChartDataItem } from '@/types/protocol';

export type DrillChartCardProps = {
  /** 第 0 层汇总 chart block */
  chart: ChartBlockData;
  /** 全局历史时间锚点 */
  anchorTime?: string;
  /** 是否挂载活跃 ECharts 实例(对话流中仅最新 3 条默认活跃) */
  active?: boolean;
  onAsk: (prompt: string) => void;
  onActivate: () => void;
};

/** 折线图系列配色 */
const LINE_COLORS = ['#4C6FFF', '#00B578', '#FF8F1F', '#9B6BFF', '#F53F3F'];

export function DrillChartCard({ chart, anchorTime = '', active = false, onAsk, onActivate }: DrillChartCardProps) {
  /**
   * 状态机选型依据是「数据形态」而非全局开关:
   * chart block 自带 details(后端一次性内联)→ 同步版;否则 → 异步明细接口版。
   * 交付方式由 services/agentService.ts 的 DRILL_MODE 决定,视图层不重复持有该决策。
   * 两个版本 API 完全同构,且该判定在组件实例生命周期内恒定
   * (block 对象由页面一次性组装,切换模式需重新提问产生新消息)
   *
   * ⚠️ React Hooks 规则要求调用顺序固定,不能用三元把 hook 调用本身包起来
   * (if/else 分支调用 hook 同样违规),这里改为两个 hook 始终调用、只取其一的结果字段,
   * 未选中的那个 hook 因为不会被消费内部状态,不影响渲染结果也不违反规则(调用顺序恒定)
   */
  const isInlineDrill = Array.isArray(chart.details) && chart.details.length > 0;
  const getAnchorTime = useMemo(() => () => anchorTime, [anchorTime]);
  const asyncDrill = useChartDrillDown(chart, getAnchorTime);
  const inlineDrill = useChartDrillDownInline(chart, getAnchorTime);
  const drill = isInlineDrill ? inlineDrill : asyncDrill;
  const { drillStack, loading, selectedItem, drillDown, jumpToLevel, goBack } = drill;

  /** 当前层级数据 */
  const stackTop = drillStack[drillStack.length - 1].data;
  /** 当前层级是否允许下钻 */
  const currentDrillable = !!stackTop.drillable;
  /** 下钻提示:内联模式明确标注零请求,便于两种模式直观对比 */
  const drillTip = isInlineDrill
    ? '点击柱体查看明细(三层数据已随回答预置,切换零请求)'
    : '点击柱体查看明细';
  /** 是否柱状图 */
  const isBar = stackTop.chartType === 'bar';

  /** 折线图点击数据点摘要 */
  const [lineSummary, setLineSummary] = useState<{ xLabel: string; items: { name: string; value: number }[] } | null>(
    null
  );

  /**
   * 图表宿主 key(性能取舍,见方案文档 Phase 5):
   * mapdemo2 的 App 端固定为常量以复用同一个 ECharts 实例,H5/小程序按「层级_父级id」重建。
   * RN 侧 EChartCard 内部已在 option 引用变化时统一 dispose + init(notMerge 整体重设),
   * 上一级坐标轴不会残留,因此同样采用常量 key,避免每次下钻整棵子树卸载重建的额外开销。
   */
  const hostKey = 'chart-host';

  /** 图表高度:折线图略高以容纳图例 */
  const chartHeight = isBar ? 300 : 320;

  /** 根据当前层级数据构建 echarts option(每次生成新引用,触发 notMerge 整体重设) */
  const echartsOption = useMemo<Record<string, unknown>>(() => {
    const data = stackTop;

    if (data.chartType === 'line') {
      return {
        color: LINE_COLORS,
        grid: { left: 8, right: 16, top: 44, bottom: 12, containLabel: true },
        legend: { top: 4, left: 'center', itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 11 } },
        // 关闭 axisPointer:tooltip.axisPointer 的 show 不在 modelHelper 可合并字段白名单内
        // (仅 type/snap/lineStyle/shadowStyle/label/animation/z),必须用顶层 axisPointer.show=false;
        // 轴不再注册 axisInfo 后 trigger:'axis' 的 tooltip 也一并失效,故显式关闭 tooltip
        axisPointer: { show: false },
        tooltip: { show: false },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: data.xAxis,
          axisLabel: { fontSize: 10, color: '#86909C' },
          axisLine: { lineStyle: { color: '#E5E6EB' } },
        },
        yAxis: {
          type: 'value',
          name: data.unit,
          axisLabel: { fontSize: 10, color: '#86909C' },
          splitLine: { lineStyle: { color: '#F2F3F5' } },
        },
        // X 轴类目超过 6 个时启用内置滑动缩放
        dataZoom: data.xAxis.length > 6 ? [{ type: 'inside' }] : undefined,
        series: data.series.map((s) => ({
          name: s.name,
          type: 'line',
          data: s.data,
          smooth: true,
          symbol: 'circle',
          symbolSize: 7,
          lineStyle: { width: 2 },
        })),
      };
    }

    // 柱状图:可下钻节点用主色,叶子节点用浅色以示区分
    // 颜色逐数据项静态携带(同 mapdemo2 §6.4 结论:函数型配置不可用,此处改为数据项自带 itemStyle)
    return {
      grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
      // 关闭 axisPointer:同上,必须用顶层 axisPointer.show=false
      axisPointer: { show: false },
      tooltip: { show: false },
      xAxis: {
        type: 'category',
        data: data.xAxis,
        axisLabel: { fontSize: 11, color: '#4E5969', interval: 0 },
        axisLine: { lineStyle: { color: '#E5E6EB' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        name: data.unit,
        axisLabel: { fontSize: 10, color: '#86909C' },
        splitLine: { lineStyle: { color: '#F2F3F5' } },
      },
      series: [
        {
          name: data.series[0].name,
          type: 'bar',
          data: (data.series[0].data as ChartDataItem[]).map((item) => ({
            value: item.value,
            itemStyle: { color: item.hasChildren ? BrandColors.primary : BrandColors.leafBar },
          })),
          barMaxWidth: 36,
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
          },
          // 禁用按压高亮:手指离开后收不到 leave,深色会一直残留
          emphasis: { disabled: true },
        },
      ],
    };
    // stackTop 引用变化(层级切换)时才重新生成 option,触发 EChartCard 的 dispose+init
  }, [stackTop]);

  /** 摘要栏文本:折线图点击数据点 / 叶子节点选中提示 */
  const summaryText = (() => {
    if (lineSummary) {
      const parts = lineSummary.items.map((it) => `${it.name} ${it.value}${stackTop.unit || ''}`);
      return `${lineSummary.xLabel}:${parts.join(' · ')}`;
    }
    if (selectedItem) {
      return `已选中「${selectedItem.name}」:${selectedItem.value}${stackTop.unit || ''}(叶子节点,无下级明细)`;
    }
    return '';
  })();

  /**
   * 点击事件处理:将 dataIndex 映射回当前层级原始业务对象
   */
  function handleItemClick(params: ChartClickParams) {
    const data = stackTop;
    if (data.chartType === 'line') {
      // 折线图:顶部摘要栏平铺各系列数值,避免移动端 Tooltip 被手指遮挡
      const idx = params.dataIndex;
      if (idx == null || idx < 0) return;
      setLineSummary({
        xLabel: data.xAxis[idx],
        items: data.series.map((s) => ({ name: s.name, value: s.data[idx] as number })),
      });
      return;
    }
    // 柱状图:映射回原始业务对象并交给下钻状态机(内部处理叶子拦截/防连点)
    const item = (data.series[0].data as ChartDataItem[])[params.dataIndex ?? -1];
    if (item) {
      void drillDown(item);
    }
  }

  /** 追问解读:拼装自然语言 prompt 触发新一轮对话 */
  function handleAsk() {
    const parts = [`请结合锚定时间 ${anchorTime} 解读「${stackTop.title}」的数据表现`];
    if (selectedItem) {
      parts.push(`重点关注「${selectedItem.name}」`);
    }
    if (drillStack.length > 1) {
      parts.push('当前处于下钻明细层级');
    }
    onAsk(parts.join(','));
  }

  return (
    <View style={styles.chartCard}>
      {/* 卡片头:标题 + 下钻提示 */}
      <View style={styles.cardHead}>
        <View style={styles.cardTitleRow}>
          <Text style={styles.cardTitle}>{stackTop.title}</Text>
          {!!stackTop.unit && <Text style={styles.unitTag}>{stackTop.unit}</Text>}
        </View>
        {isBar && currentDrillable && stackTop.level === 0 && <Text style={styles.drillTip}>{drillTip}</Text>}
      </View>

      {/* 面包屑路径 */}
      {drillStack.length > 1 && (
        <View style={styles.breadcrumb}>
          <Pressable onPress={goBack} style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}>
            <Text style={styles.backArrow}>‹</Text>
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.crumbScroll}>
            <View style={styles.crumbList}>
              {drillStack.map((node, index) => (
                <View key={index} style={styles.crumbRow}>
                  <Pressable onPress={() => jumpToLevel(index)}>
                    <Text style={[styles.crumbItem, index === drillStack.length - 1 && styles.crumbItemCurrent]}>
                      {node.title}
                    </Text>
                  </Pressable>
                  {index < drillStack.length - 1 && <Text style={styles.crumbSep}>/</Text>}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      )}

      {/* 主体:占位卡片 / 活跃图表 */}
      <View style={styles.cardBody}>
        {!active ? (
          <Pressable onPress={onActivate} style={({ pressed }) => [styles.lazyPlaceholder, pressed && styles.lazyPressed]}>
            <Text style={styles.lazyIcon}>⚡</Text>
            <Text style={styles.lazyText}>点击加载交互图表</Text>
          </Pressable>
        ) : (
          <Animated.View key={hostKey} entering={FadeIn.duration(220)} layout={LinearTransition.duration(220)}>
            <EChartCard option={echartsOption} height={chartHeight} loading={loading} onItemClick={handleItemClick} />
          </Animated.View>
        )}
      </View>

      {/* 顶部数值摘要栏:折线图数据点 / 叶子节点选中值 */}
      {!!summaryText && (
        <View style={styles.summaryBar}>
          <Text style={styles.summaryText}>{summaryText}</Text>
        </View>
      )}

      {/* 追问解读入口 */}
      <Pressable onPress={handleAsk} style={({ pressed }) => [styles.askBtn, pressed && styles.askBtnPressed]}>
        <Text style={styles.askIcon}>✦</Text>
        <Text style={styles.askLabel}>让 Agent 解读当前数据</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  chartCard: {
    backgroundColor: '#ffffff',
    borderRadius: rp(20),
    padding: rp(24),
    marginVertical: rp(16),
    shadowColor: 'rgba(31, 45, 61, 0.06)',
    shadowOffset: { width: 0, height: rp(4) },
    shadowOpacity: 1,
    shadowRadius: rp(16),
    elevation: 2,
  },
  cardHead: {
    marginBottom: rp(12),
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(12),
  },
  cardTitle: {
    fontSize: rp(30),
    fontWeight: '600',
    color: BrandColors.textPrimary,
  },
  unitTag: {
    fontSize: rp(20),
    color: BrandColors.textSecondary,
    backgroundColor: BrandColors.inputBg,
    borderRadius: rp(8),
    paddingHorizontal: rp(12),
    paddingVertical: rp(2),
    overflow: 'hidden',
  },
  drillTip: {
    marginTop: rp(6),
    fontSize: rp(22),
    color: BrandColors.primary,
  },
  breadcrumb: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: rp(8),
  },
  backBtn: {
    width: rp(48),
    height: rp(48),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: rp(24),
    backgroundColor: BrandColors.inputBg,
    marginRight: rp(12),
  },
  backBtnPressed: {
    opacity: 0.7,
  },
  backArrow: {
    fontSize: rp(32),
    color: BrandColors.textMuted,
    lineHeight: rp(36),
  },
  crumbScroll: {
    flex: 1,
  },
  crumbList: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  crumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  crumbItem: {
    fontSize: rp(24),
    color: BrandColors.textSecondary,
  },
  crumbItemCurrent: {
    color: BrandColors.textPrimary,
    fontWeight: '600',
  },
  crumbSep: {
    marginHorizontal: rp(10),
    color: '#C9CDD4',
    fontSize: rp(22),
  },
  cardBody: {
    position: 'relative',
  },
  lazyPlaceholder: {
    height: 300,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: rp(16),
    backgroundColor: '#F7F8FA',
    borderWidth: rp(2),
    borderStyle: 'dashed',
    borderColor: '#C9CDD4',
    borderRadius: rp(16),
  },
  lazyPressed: {
    opacity: 0.7,
  },
  lazyIcon: {
    fontSize: rp(40),
  },
  lazyText: {
    fontSize: rp(26),
    color: BrandColors.textSecondary,
  },
  summaryBar: {
    marginTop: rp(12),
    backgroundColor: BrandColors.primarySoft,
    borderRadius: rp(12),
    paddingVertical: rp(14),
    paddingHorizontal: rp(20),
  },
  summaryText: {
    fontSize: rp(24),
    color: BrandColors.primary,
  },
  askBtn: {
    marginTop: rp(16),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: rp(10),
    height: rp(72),
    borderRadius: rp(16),
    backgroundColor: BrandColors.primarySoft,
  },
  askBtnPressed: {
    opacity: 0.7,
  },
  askIcon: {
    color: BrandColors.primary,
    fontSize: rp(26),
  },
  askLabel: {
    fontSize: rp(26),
    color: BrandColors.primary,
    fontWeight: '500',
  },
});
