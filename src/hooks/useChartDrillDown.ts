/**
 * 图表下钻状态机(异步明细接口版,对应 mapdemo2/src/composables/useChartDrillDown.js)
 * ---------------------------------------------------------------------------
 * - 层级栈 drillStack:第 0 层为汇总数据,点击 hasChildren 节点逐级压栈
 * - 前端缓存 cacheMap:以 `${parentId}_${targetLevel}_${anchorTime}` 为键,重复下钻秒回
 * - 防连点锁 loading:请求期间锁定点击并展示局部 Loading 遮罩
 * - 叶子节点拦截:hasChildren=false 时仅更新选中高亮,不发起请求
 *
 * Vue → React 迁移要点(见方案文档 §5.2):
 * - `ref([...])` + `.value.push(...)` 原地变异 → `useState` + 构造新数组(setDrillStack(prev => [...]))
 * - `shallowRef` 不参与深追踪,这里 selectedItem 只是给摘要栏展示用的普通对象,改用 useState
 * - cacheMap 用 useRef(new Map()) 而非 useState——纯查表缓存,不需要触发重渲染,
 *   误用 state 会导致每次下钻命中缓存也白白重渲染一次
 * - uni.showToast → 全局单例 showToast()
 */
import { useCallback, useRef, useState } from 'react';
import { getChartDrillDownDetail } from '@/services/agentService';
import { showToast } from '@/components/ui/Toast';
import type { ChartBlockData, ChartDataItem } from '@/types/protocol';

/** 层级栈节点: [{ level, title, parentId, data }] */
export type DrillStackNode = {
  level: number;
  title: string;
  parentId: string | null;
  data: ChartBlockData;
};

export type UseChartDrillDownResult = {
  drillStack: DrillStackNode[];
  loading: boolean;
  selectedItem: ChartDataItem | null;
  /**
   * 下钻:返回是否发生了层级压栈(叶子拦截/请求失败/防连点命中均为 false)
   * 异步版返回 Promise<boolean>,内联版(useChartDrillDownInline)同步返回 boolean,
   * 两者共用此类型定义,调用方(DrillChartCard)统一 `void drillDown(...)` 不关心同步/异步
   */
  drillDown: (clickedItem: ChartDataItem) => boolean | Promise<boolean>;
  jumpToLevel: (index: number) => void;
  goBack: () => void;
};

/**
 * @param chartBlock 第 0 层汇总 chart block
 * @param getAnchorTime 获取全局时间锚点(用函数而非固定值,对齐 mapdemo2 里 anchorTime 可能随页面切换的写法)
 */
export function useChartDrillDown(
  chartBlock: ChartBlockData,
  getAnchorTime: () => string
): UseChartDrillDownResult {
  /** 层级栈 */
  const [drillStack, setDrillStack] = useState<DrillStackNode[]>([
    { level: 0, title: chartBlock.title, parentId: null, data: chartBlock },
  ]);
  /** 明细缓存(不需要触发重渲染,用 ref 而非 state) */
  const cacheMapRef = useRef(new Map<string, ChartBlockData>());
  /** 防连点锁 */
  const [loading, setLoading] = useState(false);
  /** 当前层级选中项(叶子点击高亮/数值提示) */
  const [selectedItem, setSelectedItem] = useState<ChartDataItem | null>(null);

  /** 当前层级视图数据 */
  const currentLevel = useCallback(() => drillStack[drillStack.length - 1], [drillStack]);

  /**
   * 下钻:校验 hasChildren,查询缓存或明细接口,成功后压栈
   * @param clickedItem 被点击的业务数据对象(series[0].data[index])
   */
  const drillDown = useCallback(
    async (clickedItem: ChartDataItem): Promise<boolean> => {
      // 防连点:请求期间锁定(读 ref 快照避免闭包捕获到过期的 state 值)
      if (loading) return false;
      // 叶子节点拦截:仅更新选中高亮与数值提示,不发起下钻
      if (!clickedItem || !clickedItem.hasChildren) {
        setSelectedItem(clickedItem || null);
        return false;
      }
      const current = currentLevel();
      const targetLevel = current.level + 1;
      const anchorTime = getAnchorTime();
      const cacheKey = `${clickedItem.id}_${targetLevel}_${anchorTime}`;

      setLoading(true);
      try {
        let detail = cacheMapRef.current.get(cacheKey);
        if (!detail) {
          detail = await getChartDrillDownDetail({
            chartId: chartBlock.chartId,
            parentId: clickedItem.id,
            targetLevel,
            anchorTime,
          });
          cacheMapRef.current.set(cacheKey, detail);
        }
        setDrillStack((prev) => [
          ...prev,
          { level: detail!.level ?? targetLevel, title: detail!.title, parentId: clickedItem.id, data: detail! },
        ]);
        setSelectedItem(null);
        return true;
      } catch (e) {
        console.error('下钻明细加载失败:', e);
        showToast('明细加载失败,请重试');
        return false;
      } finally {
        setLoading(false);
      }
    },
    [chartBlock.chartId, currentLevel, getAnchorTime, loading]
  );

  /**
   * 面包屑跳转:截断层级栈至 index + 1,即时恢复对应层级(命中缓存)
   * @param index 目标层级在栈中的下标
   */
  const jumpToLevel = useCallback(
    (index: number) => {
      if (loading) return;
      if (index < 0 || index >= drillStack.length - 1) return;
      setDrillStack((prev) => prev.slice(0, index + 1));
      setSelectedItem(null);
    },
    [drillStack.length, loading]
  );

  /** 快捷返回上一级 */
  const goBack = useCallback(() => {
    if (loading) return;
    setDrillStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
    setSelectedItem(null);
  }, [loading]);

  return { drillStack, loading, selectedItem, drillDown, jumpToLevel, goBack };
}
