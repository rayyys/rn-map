/**
 * 对话主页面(React Native 版,对应 mapdemo2 src/pages/chat/index.vue)
 * ---------------------------------------------------------------------------
 * - 顶部栏:标题 + 返回首页入口(statusBarHeight 用 useSafeAreaInsets 替代 uni.getSystemInfoSync)
 * - 中部消息流:空对话欢迎态(一键演示卡片)/ 混排消息列表,自动滚动至最新回复
 * - 底部输入区:TextInput + 发送按钮(发送期间禁用连点)
 * - 页面状态机全部收敛在 useChatSession()(见 hooks/useChatSession.ts),本文件只负责渲染与滚动指令注入
 * - 图表/地图卡片此处先走 MessageItem 的 renderChart/renderLocation 缺省占位分支,Phase 5/6 补齐
 *
 * ⭐ 阶段 3 看这份文件只要拿一个东西:“页面组件应该多空”。
 *   全文几乎找不到 useState —— 状态全在 useChatSession() 里,本组件只做三件事:
 *   调 hook 拿数据 → 画 JSX → 把 ref/命令式操作(滚动)注回去。
 *   养成这个习惯,后面无论 Vue 还是 React,项目都不会差。
 */
import { useEffect, useRef } from 'react';
import {
  type ScrollViewInstance,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DrillChartCard } from '@/components/chart/DrillChartCard';
import { EmbeddedMapCard } from '@/components/chat/EmbeddedMapCard';
import { MessageItem } from '@/components/chat/MessageItem';
import { BrandColors } from '@/constants/theme';
import { drillModeLabel, useChatSession } from '@/hooks/useChatSession';
import { rp } from '@/utils/responsive';
import type { ChartBlockData, LocationBlockData, RenderBlock } from '@/types/protocol';

/** 欢迎态一键演示卡片(内容照搬 mapdemo2 demoCards) */
const DEMO_CARDS = [
  { icon: '📊', label: '查看历史订单大类汇总', sub: '柱状图 + 2 级下钻明细', prompt: '查看历史订单大类汇总' },
  { icon: '🗺️', label: '各大区订单分布下钻', sub: '大区 → 城市 → 渠道 · 三层', prompt: '查看各大区订单分布' },
  { icon: '📈', label: '展示近7日各渠道订单变化', sub: '多渠道趋势折线对比', prompt: '展示近7日各渠道订单变化曲线' },
  { icon: '📍', label: '查看核心运营站点位置', sub: '内嵌静态地图预览', prompt: '查看核心运营站点位置' },
  { icon: '🧭', label: '导航到核心运营站点', sub: '唤起外部地图应用', prompt: '查看核心运营站点位置并导航' },
];

export default function ChatScreen() {
  // 顶部一排 Hook 调用就是这个组件的“依赖清单”。
  // ❗ Hooks 规则第一条:必须在函数顶层调用,不能放在 if/for/三元里 ——
  //   因为 React 靠“调用顺序”把每次渲染的 hook 状态对上号。
  /** 安全区高度(刘海屏/底部尾条),对应 uni-app 里自己算 statusBarHeight 的那堆代码 */
  const insets = useSafeAreaInsets();
  /**
   * useRef 存的是“组件实例上的一个盒子”,改 .current 不会重渲染。
   * RN 0.88 起 ScrollView 为函数组件,ref 类型是 ScrollViewInstance(命令式方法定义在上面),
   * 不再是旧的 class 组件实例类型,用 useRef<ScrollView> 会报 scrollToEnd 不存在
   */
  const scrollRef = useRef<ScrollViewInstance>(null);

  /**
   * ⭐ 页面唯一的“数据 + 事件”来源:从自定义 Hook 一次性解构。
   * 看到这一行就能知道整个页面有哪些状态、支持哪些交互 —— 这就是把逻辑下沉到 hook 的好处。
   * 注意 setInputText 也被传下去了,因为输入框是“受控组件”(下面 TextInput 那段)。
   */
  const {
    messages,
    inputText,
    setInputText,
    sending,
    anchorTime,
    registerScrollToBottom,
    sendMessage,
    onChipSelect,
    onChartAsk,
    onChartActivate,
    onStop,
    onBackHome,
  } = useChatSession();

  // 挂载后注册滚动指令给 hook(不可在 render 阶段访问 ref,React Compiler 严格规则),
  // 之后 hook 内部通过该回调间接调用 scrollToEnd,不依赖重渲染
  // ⭐ 这个 useEffect 依赖 [registerScrollToBottom],含义是“只在函数身份变化时重注一次”。
  //   对比 Vue:这就是 onMounted 里干的事,React 靠 useEffect + 依赖数组表达。
  useEffect(() => {
    registerScrollToBottom(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  }, [registerScrollToBottom]);

  return (
    <View style={styles.page}>
      {/* 顶部栏 */}
      <View style={[styles.topBar, { paddingTop: insets.top }]}>
        <View style={styles.topBarInner}>
          <View style={styles.topTitleWrap}>
            <LinearGradient
              colors={[BrandColors.primaryLight, BrandColors.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.topLogo}>
              <Text style={styles.topLogoText}>✦</Text>
            </LinearGradient>
            <Text style={styles.topTitle}>AI 数据助手</Text>
          </View>
          {/* 返回首页入口:重置对话回到欢迎态 */}
          <Pressable
            onPress={onBackHome}
            style={({ pressed }) => [styles.homeBtn, pressed && styles.homeBtnPressed]}>
            <Text style={styles.homeIcon}>&lt;</Text>
            <Text style={styles.homeText}>首页</Text>
          </Pressable>
        </View>
      </View>

      {/* 消息流 */}
      <ScrollView
        ref={scrollRef}
        style={styles.chatScroll}
        contentContainerStyle={styles.chatScrollContent}
        keyboardShouldPersistTaps="handled">
        {/* ⭐ 整块内容的“空态/列表”切换就是三元表达式: `条件 ? A : B`,
            等价于 v-if / v-else。JSX 里一切皆表达式,所以你能在 return 里写 if/for 的替代物。 */}
        {messages.length === 0 ? (
          <View style={styles.welcome}>
            <LinearGradient
              colors={[BrandColors.primaryLight, BrandColors.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.welcomeIcon}>
              <Text style={styles.welcomeIconText}>✦</Text>
            </LinearGradient>
            <Text style={styles.welcomeTitle}>你好,我是数据助手</Text>
            <Text style={styles.welcomeDesc}>
              可以向我提问订单汇总、趋势分析或站点导航,所有数据基于演示基准时间({anchorTime})生成
            </Text>
            {/* 当前下钻数据交付方式(开关在 services/agentService.ts 的 DRILL_MODE) */}
            <View style={styles.modeTip}>
              <Text style={styles.modeTipLabel}>下钻数据交付</Text>
              <Text style={styles.modeTipValue}>{drillModeLabel}</Text>
            </View>
            <View style={styles.demoCards}>
              {/* 静态数组 + map 渲染:DEMO_CARDS 是模块常量(写在组件外面),
                  不会随重渲染重建,也不占 state —— 固定数据就该这么放。 */}
              {DEMO_CARDS.map((card, index) => (
                <Pressable
                  key={index}
                  // `void sendMessage(...)` :sendMessage 是 async 函数,返回 Promise,
                  // 事件回调不 await 它 —— 前面加 void 是显式告知“我故意丢弃这个 Promise”,
                  // 也是绕过 eslint 的 no-floating-promises 规则。
                  onPress={() => void sendMessage(card.prompt)}
                  style={({ pressed }) => [styles.demoCard, pressed && styles.demoCardPressed]}>
                  <Text style={styles.demoCardIcon}>{card.icon}</Text>
                  <View style={styles.demoCardTexts}>
                    <Text style={styles.demoCardLabel}>{card.label}</Text>
                    <Text style={styles.demoCardSub}>{card.sub}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.messageList}>
            {/* 列表 key 用业务 id(msg.id)而不是 index —— 消息列表会不断追加/修改,
                用 index 当 key 会让 React 把旧节点错认成新节点。 */}
            {messages.map((msg) => (
              <MessageItem
                key={msg.id}
                message={msg}
                // 下面几个箭头函数都是“内联创建的回调”。对初学者来说这是最直接的写法;
                // 想进阶就思考一下:父组件每次重渲染都会新建这些函数 → 子组件拿到的 prop 变了
                // → 子组件跟着重渲染。这就是 React 性能优化要上 React.memo / useCallback 的原因。
                onStop={() => onStop(msg.id)}
                onChipSelect={onChipSelect}
                // 用闭包把 msg.id 绑进去,对应 Vue 的 @stop="onStop(msg.id)"
                onChartAsk={onChartAsk}
                onChartActivate={(blockIndex) => onChartActivate(msg.id, blockIndex)}
                // ⭐ render prop(渲染插槽):父组件把一个“返回 JSX 的函数”传下去,
                //   子组件在合适位置调用它 —— React 版的具名插槽 + 作用域插槽。
                renderChart={(block: RenderBlock, blockIndex: number, anchor?: string) => (
                  <DrillChartCard
                    chart={block as ChartBlockData}
                    anchorTime={anchor}
                    active={!!block.active}
                    onAsk={onChartAsk}
                    onActivate={() => onChartActivate(msg.id, blockIndex)}
                  />
                )}
                renderLocation={(block: RenderBlock) => <EmbeddedMapCard location={block as LocationBlockData} />}
              />
            ))}
            <View style={styles.chatBottomSentinel} />
          </View>
        )}
      </ScrollView>

      {/* 底部输入区 */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}>
        <View style={[styles.inputBar, { paddingBottom: rp(18) + insets.bottom }]}>
          {/* ⭐ React 没有 v-model!输入框是“受控组件”:
              value 从 state 来,onChangeText 把输入写回 state,一往一来形成同步。
              好处是输入内容随时可用于校验/禁用按钮(下面 disabled 就直接读了 inputText)。
              代价是每敲一个字都会重渲染本组件 —— RN 里这种量级没问题。 */}
          <TextInput
            value={inputText}
            onChangeText={setInputText}
            editable={!sending}
            returnKeyType="send"
            onSubmitEditing={() => void sendMessage(inputText)}
            blurOnSubmit={false}
            placeholder="输入问题,或点击胶囊快速提问"
            placeholderTextColor="#A8AEB8"
            style={styles.chatInput}
          />
          <Pressable
            onPress={() => void sendMessage(inputText)}
            // disabled 是一个“从 state 算出来的表达式”,不是另一个 state ——
            // 能派生的就别存,这样永远不会出现“锁忘了释放”。
            disabled={sending || !inputText.trim()}
            style={({ pressed }) => [
              styles.sendBtn,
              (sending || !inputText.trim()) && styles.sendBtnDisabled,
              pressed && styles.sendBtnPressed,
            ]}>
            <LinearGradient
              colors={[BrandColors.primary, BrandColors.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.sendBtnGradient}>
              <Text style={styles.sendText}>{sending ? '...' : '发送'}</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    flexDirection: 'column',
    backgroundColor: BrandColors.bg,
  },
  topBar: {
    backgroundColor: 'rgba(245, 247, 250, 0.96)',
    zIndex: 10,
  },
  topBarInner: {
    height: rp(100),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: rp(28),
  },
  topTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(14),
  },
  topLogo: {
    width: rp(56),
    height: rp(56),
    borderRadius: rp(28),
    alignItems: 'center',
    justifyContent: 'center',
  },
  topLogoText: {
    color: '#ffffff',
    fontSize: rp(28),
  },
  topTitle: {
    fontSize: rp(34),
    fontWeight: '600',
    color: BrandColors.textPrimary,
  },
  homeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(8),
    backgroundColor: '#ffffff',
    borderWidth: rp(2),
    borderColor: BrandColors.border,
    borderRadius: rp(32),
    paddingVertical: rp(10),
    paddingHorizontal: rp(22),
  },
  homeBtnPressed: {
    backgroundColor: BrandColors.inputBg,
  },
  homeIcon: {
    fontSize: rp(24),
    color: BrandColors.textMuted,
  },
  homeText: {
    fontSize: rp(24),
    color: BrandColors.textMuted,
  },
  chatScroll: {
    flex: 1,
  },
  chatScrollContent: {
    flexGrow: 1,
  },
  welcome: {
    paddingTop: rp(120),
    paddingHorizontal: rp(48),
    paddingBottom: rp(60),
    alignItems: 'center',
  },
  welcomeIcon: {
    width: rp(108),
    height: rp(108),
    borderRadius: rp(54),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: rp(32),
    shadowColor: 'rgba(76, 111, 255, 0.35)',
    shadowOffset: { width: 0, height: rp(12) },
    shadowOpacity: 1,
    shadowRadius: rp(16),
    elevation: 6,
  },
  welcomeIconText: {
    color: '#ffffff',
    fontSize: rp(52),
  },
  welcomeTitle: {
    fontSize: rp(38),
    fontWeight: '600',
    color: BrandColors.textPrimary,
    marginBottom: rp(14),
  },
  welcomeDesc: {
    fontSize: rp(25),
    color: BrandColors.textSecondary,
    textAlign: 'center',
    lineHeight: rp(40),
    marginBottom: rp(24),
  },
  modeTip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(12),
    marginBottom: rp(40),
    paddingVertical: rp(10),
    paddingHorizontal: rp(24),
    backgroundColor: BrandColors.primarySoft,
    borderRadius: rp(32),
  },
  modeTipLabel: {
    fontSize: rp(22),
    color: BrandColors.textSecondary,
  },
  modeTipValue: {
    fontSize: rp(22),
    color: BrandColors.primary,
    fontWeight: '500',
  },
  demoCards: {
    width: '100%',
    gap: rp(20),
  },
  demoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(22),
    backgroundColor: '#ffffff',
    borderRadius: rp(20),
    paddingVertical: rp(28),
    paddingHorizontal: rp(30),
    shadowColor: 'rgba(31, 45, 61, 0.05)',
    shadowOffset: { width: 0, height: rp(4) },
    shadowOpacity: 1,
    shadowRadius: rp(16),
    elevation: 2,
  },
  demoCardPressed: {
    transform: [{ scale: 0.98 }],
  },
  demoCardIcon: {
    fontSize: rp(40),
  },
  demoCardTexts: {
    flex: 1,
    gap: rp(6),
  },
  demoCardLabel: {
    fontSize: rp(28),
    fontWeight: '500',
    color: BrandColors.textPrimary,
  },
  demoCardSub: {
    fontSize: rp(22),
    color: BrandColors.textSecondary,
  },
  messageList: {
    paddingTop: rp(24),
    paddingHorizontal: rp(28),
    paddingBottom: rp(24),
  },
  chatBottomSentinel: {
    height: rp(8),
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(18),
    padding: rp(18),
    paddingHorizontal: rp(28),
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#EBEEF2',
    zIndex: 10,
  },
  chatInput: {
    flex: 1,
    height: rp(76),
    backgroundColor: BrandColors.inputBg,
    borderRadius: rp(40),
    paddingHorizontal: rp(32),
    fontSize: rp(27),
    color: BrandColors.textPrimary,
  },
  sendBtn: {
    borderRadius: rp(40),
    overflow: 'hidden',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  sendBtnPressed: {
    opacity: 0.85,
  },
  sendBtnGradient: {
    height: rp(76),
    paddingHorizontal: rp(36),
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: {
    color: '#ffffff',
    fontSize: rp(27),
    fontWeight: '500',
  },
});
