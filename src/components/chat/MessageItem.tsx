/**
 * 单条消息容器(React Native 版)
 * - user 消息:右侧气泡
 * - assistant 消息:左侧头像 + 内容区
 *   - thinking:思考态动效(「正在思考与查询数据...」)
 *   - blocks 按 type 顺序分发渲染,流式完成前仅展示 markdown,完成后平滑淡入其余区块
 *
 * 迁移说明:
 * - Vue 版 `#ifndef APP-PLUS` 才启用 <transition>(App 逻辑层无 DOM,CSS 动画钩子会抛错);
 *   RN 没有这个限制,统一用 Reanimated 的 FadeInDown 做进场动画
 * - DrillChartCard / EmbeddedMapCard 属于 Phase 5/6,本文件先通过 renderChart/renderLocation
 *   两个可选 props 注入渲染器,未注入时展示占位框,不阻塞 Phase 4 主流程联调
 * - linear-gradient → expo-linear-gradient;box-shadow 保留 RN 原生 shadow* 属性
 *
 * ⭐ 阶段 3 重点:一份组件同时处理“多种数据形态”时怎么写才不乱。
 *   Vue 靠多个子组件 + 具名插槽拆;React 的常见做法是同一个文件里定义多个
 *   小函数组件(见底部 ThinkingArea / BouncingDot / PlaceholderBlock),
 *   它们共用一个 styles —— 这叫“局部组件”,不导出、只服务当前文件。
 */
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { MarkdownBlock } from '@/components/chat/MarkdownBlock';
import { ActionChips } from '@/components/chat/ActionChips';
import { BrandColors } from '@/constants/theme';
import { rp } from '@/utils/responsive';
import type { ActionItem, ChatMessage, RenderBlock } from '@/types/protocol';

/**
 * 对外契约全部写在类型里 —— React 没有 defineProps,props 类型就是组件文档。
 * 前四个是“回调函数型 prop”(相当于 Vue 的 emit),最后两个是“渲染函数型 prop”(插槽)。
 */
export type MessageItemProps = {
  message: ChatMessage;
  onStop: () => void;
  onChipSelect: (item: ActionItem) => void;
  onChartAsk: (prompt: string) => void;
  onChartActivate: (blockIndex: number) => void;
  /**
   * Phase 5 未完成前的图表占位渲染器;index 用于回传 onActivate 时定位到具体 block
   * ⭐ `(…) => React.ReactNode` 类型的 prop 叫 render prop:父组件传“怎么画”,
   *   子组件决定“何时画、在哪画” —— React 版的具名插槽 + 作用域插槽。
   *   加了 `?` 所以可选,没传时下面会退回到 <PlaceholderBlock/>。
   */
  renderChart?: (block: RenderBlock, index: number, anchorTime?: string) => React.ReactNode;
  /** Phase 6 未完成前的地图卡片占位渲染器 */
  renderLocation?: (block: RenderBlock) => React.ReactNode;
};

/**
 * ⭐ 提前 return(守卫式写法):用户消息与助手消息布局完全不同时,
 *   写两个 return 比在模板里堆 v-if 干净得多。
 *   注意:如果要在分支后面调 hook,就违反 Hooks 规则了 ——
 *   本组件所有分支里都没调 hook,所以这种写法安全。
 */
export function MessageItem({
  message,
  onStop,
  onChipSelect,
  onChartAsk,
  onChartActivate,
  renderChart,
  renderLocation,
}: MessageItemProps) {
  if (message.role === 'user') {
    return (
      <View style={styles.item}>
        <View style={styles.userRow}>
          <LinearGradient
            colors={[BrandColors.primary, BrandColors.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.userBubble}>
            <Text style={styles.userText}>{message.text}</Text>
          </LinearGradient>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.item}>
      <View style={styles.assistantRow}>
        <LinearGradient
          colors={[BrandColors.primaryLight, BrandColors.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.avatar}>
          <Text style={styles.avatarIcon}>✦</Text>
        </LinearGradient>
        <View style={styles.assistantBody}>
          {/* ⭐ 三元嵌套 + && 串联,就是 React 版的 v-if / v-else-if。
              读到头晕时的技巧:把它当普通 JS 表达式看,而不是当模板看。 */}
          {message.status === 'thinking' ? (
            <ThinkingArea onStop={onStop} />
          ) : (
            <View style={styles.assistantContent}>
              {message.blocks && message.blocks.length > 0 && (
                <View style={styles.blocksWrap}>
                  {/* 两层“条件渲染”套在一起:
                      1) block.visible ? … : null  → 控制这个块画不画
                      2) block.type === 'chart' && … → 控制画哪个子组件
                      这就是 React 没有 v-if/v-component 时最直白的分发写法。 */}
                  {message.blocks.map((block, index) =>
                    block.visible ? (
                      <Animated.View key={index} entering={FadeInDown.duration(400)} style={styles.blockHost}>
                        {block.type === 'markdown' && (
                          // 这里的 as 是 TypeScript 断言:告诉编译器“我确定 block 上有 content 字段”。
                          // 因为 RenderBlock 是多种 block 的联合类型,没收窄就不能直接访问。
                          // 更优雅的写法是类型守卫,Demo 里常用断言。
                          <MarkdownBlock content={(block as { content?: string }).content} />
                        )}
                        {block.type === 'chart' &&
                          (renderChart ? (
                            renderChart(block, index, message.anchorTime)
                          ) : (
                            <PlaceholderBlock label="[图表占位]" />
                          ))}
                        {block.type === 'location' &&
                          (renderLocation ? (
                            renderLocation(block)
                          ) : (
                            <PlaceholderBlock label="[地图卡片占位]" />
                          ))}
                        {block.type === 'actions' && (
                          <ActionChips
                            items={(block as { items?: ActionItem[] }).items}
                            onSelect={onChipSelect}
                          />
                        )}
                      </Animated.View>
                    ) : null
                  )}
                </View>
              )}
              {message.status === 'stopped' && (
                <View style={styles.stoppedTip}>
                  <View style={styles.stoppedSquare} />
                  <Text style={styles.stoppedText}>思考已手动停止</Text>
                </View>
              )}
              {message.status === 'done' &&
                (!message.blocks || message.blocks.length === 0) &&
                message.interrupted && (
                  <View style={styles.stoppedTip}>
                    <View style={styles.stoppedSquare} />
                    <Text style={styles.stoppedText}>回复已中断</Text>
                  </View>
                )}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

/** 局部小组件:不导出、只给本文件用。同一个 styles 对象可以被它们共享引用。 */
function PlaceholderBlock({ label }: { label: string }) {
  return (
    <View style={styles.placeholder}>
      <Text style={styles.placeholderText}>{label}</Text>
    </View>
  );
}

/** 思考态:三个弹跳圆点 + 「正在思考与查询数据...」 + 停止思考按钮 */
function ThinkingArea({ onStop }: { onStop: () => void }) {
  return (
    <View style={styles.thinkingArea}>
      <View style={styles.thinkingWrap}>
        {/* 同一个组件渲染三次,只靠 prop 区分 → delay 写进子组件的 useEffect 依赖,
            它一变就会重新发动画。注意 key 这里没写:因为这三个节点位置固定不会重排。 */}
        <BouncingDot delay={0} />
        <BouncingDot delay={150} />
        <BouncingDot delay={300} />
        <Text style={styles.thinkingText}>正在思考与查询数据...</Text>
      </View>
      <Pressable onPress={onStop} style={({ pressed }) => [styles.stopBtn, pressed && styles.stopBtnPressed]}>
        <View style={styles.stopSquare} />
        <Text style={styles.stopBtnText}>停止思考</Text>
      </Pressable>
    </View>
  );
}

/** 预先在模块作用域换算好弹跳距离,避免在 worklet 里调用普通 JS 函数(rp())
 *  —— “模块级常量”在 React 项目里很常用:只算一次,所有组件实例共享。 */
const BOUNCE_DISTANCE_DP = rp(8);

/**
 * BouncingDot —— 60 行里最容易误解的一段,值得单独读
 * ---------------------------------------------------------------------------
 * 关键认知:这里的 0→1 变化**不是** useState。SharedValue 活在动画层(UI 线程),
 * 改它不会让 React 重渲染 —— 60fps 的动画如果靠 setState 驱动,界面直接卡死。
 * 这就是 RN 动画库都要自己搞一套“值容器”的原因,与 Vue/Web 里直接改 CSS 不同。
 */
function BouncingDot({ delay }: { delay: number }) {
  // 一个“响应式但跨线程”的数值容器(用法类似 ref,但赋值是 .value = x)
  const progress = useSharedValue(0);

  useEffect(() => {
    // 进场:延迟 delay 后,无限重复“0.5s 到 1 再 0.5s 回 0”
    progress.value = withDelay(
      delay,
      withRepeat(
        withSequence(withTiming(1, { duration: 500 }), withTiming(0, { duration: 500 })),
        -1,
        false
      )
    );
    // 卸载时把值复位 —— 动画库不会自动回收,不清就会留下脉动的幽灵节点
    return () => {
      progress.value = 0;
    };
  }, [progress, delay]);

  /**
   * useAnimatedStyle 里的函数是 worklet(会被编译到 UI 线程执行)。
   * 两个实际约束:① 里面只能读 SharedValue,不能读普通 React 变量;
   * ② 不能调普通 JS 函数 —— 所以上面把 rp(8) 提前算成模块常量。
   */
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -BOUNCE_DISTANCE_DP * progress.value }],
    opacity: 0.4 + 0.6 * progress.value,
  }));

  // 注意是 Animated.View 而不是 View,并且样式用数组叠上去
  return <Animated.View style={[styles.dot, animatedStyle]} />;
}

const styles = StyleSheet.create({
  item: {
    marginBottom: rp(36),
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  userBubble: {
    maxWidth: '78%',
    borderRadius: rp(24),
    borderTopLeftRadius: rp(24),
    borderTopRightRadius: rp(24),
    borderBottomLeftRadius: rp(24),
    borderBottomRightRadius: rp(8),
    paddingVertical: rp(20),
    paddingHorizontal: rp(28),
  },
  userText: {
    color: '#ffffff',
    fontSize: rp(28),
    lineHeight: rp(28) * 1.6,
  },
  assistantRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: rp(16),
  },
  avatar: {
    width: rp(64),
    height: rp(64),
    borderRadius: rp(32),
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: 'rgba(76, 111, 255, 0.3)',
    shadowOffset: { width: 0, height: rp(4) },
    shadowOpacity: 1,
    shadowRadius: rp(12),
    elevation: 3,
  },
  avatarIcon: {
    color: '#ffffff',
    fontSize: rp(32),
  },
  assistantBody: {
    flex: 1,
    minWidth: 0,
  },
  thinkingArea: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  thinkingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(10),
    paddingVertical: rp(24),
  },
  dot: {
    width: rp(12),
    height: rp(12),
    borderRadius: rp(6),
    backgroundColor: BrandColors.primary,
  },
  thinkingText: {
    marginLeft: rp(8),
    fontSize: rp(25),
    color: BrandColors.textSecondary,
  },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(12),
    marginTop: rp(12),
    paddingVertical: rp(14),
    paddingHorizontal: rp(30),
    borderRadius: rp(36),
    backgroundColor: '#E5E6EB',
  },
  stopBtnPressed: {
    backgroundColor: '#D5D8DE',
    transform: [{ scale: 0.96 }],
  },
  stopSquare: {
    width: rp(18),
    height: rp(18),
    backgroundColor: BrandColors.textSecondary,
    borderRadius: rp(4),
  },
  stopBtnText: {
    fontSize: rp(24),
    color: BrandColors.textMuted,
  },
  assistantContent: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  blocksWrap: {
    width: '100%',
  },
  blockHost: {
    width: '100%',
  },
  stoppedTip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(12),
    marginTop: rp(4),
    paddingVertical: rp(14),
    paddingHorizontal: rp(26),
    backgroundColor: BrandColors.inputBg,
    borderRadius: rp(16),
  },
  stoppedSquare: {
    width: rp(16),
    height: rp(16),
    backgroundColor: '#C9CDD4',
    borderRadius: rp(4),
  },
  stoppedText: {
    fontSize: rp(24),
    color: BrandColors.textSecondary,
  },
  placeholder: {
    alignSelf: 'stretch',
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    borderColor: BrandColors.border,
    borderRadius: rp(16),
    paddingVertical: rp(40),
    alignItems: 'center',
    backgroundColor: BrandColors.card,
  },
  placeholderText: {
    fontSize: rp(24),
    color: BrandColors.textSecondary,
  },
});
