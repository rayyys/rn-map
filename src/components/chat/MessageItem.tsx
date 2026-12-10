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

export type MessageItemProps = {
  message: ChatMessage;
  onStop: () => void;
  onChipSelect: (item: ActionItem) => void;
  onChartAsk: (prompt: string) => void;
  onChartActivate: (blockIndex: number) => void;
  /** Phase 5 未完成前的图表占位渲染器;index 用于回传 onActivate 时定位到具体 block */
  renderChart?: (block: RenderBlock, index: number, anchorTime?: string) => React.ReactNode;
  /** Phase 6 未完成前的地图卡片占位渲染器 */
  renderLocation?: (block: RenderBlock) => React.ReactNode;
};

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
          {message.status === 'thinking' ? (
            <ThinkingArea onStop={onStop} />
          ) : (
            <View style={styles.assistantContent}>
              {message.blocks && message.blocks.length > 0 && (
                <View style={styles.blocksWrap}>
                  {message.blocks.map((block, index) =>
                    block.visible ? (
                      <Animated.View key={index} entering={FadeInDown.duration(400)} style={styles.blockHost}>
                        {block.type === 'markdown' && (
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

/** 预先在模块作用域换算好弹跳距离,避免在 worklet 里调用普通 JS 函数(rp()) */
const BOUNCE_DISTANCE_DP = rp(8);

function BouncingDot({ delay }: { delay: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(
        withSequence(withTiming(1, { duration: 500 }), withTiming(0, { duration: 500 })),
        -1,
        false
      )
    );
    return () => {
      progress.value = 0;
    };
  }, [progress, delay]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -BOUNCE_DISTANCE_DP * progress.value }],
    opacity: 0.4 + 0.6 * progress.value,
  }));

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
