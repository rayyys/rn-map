/**
 * 快捷追问 / 演示建议胶囊按钮组
 * - actions block 渲染器,点击胶囊即以对应 prompt 发起新一轮对话
 *
 * 迁移说明:对照 mapdemo2/src/components/chat/ActionChips.vue 逐属性换算,
 * rpx 全部走 rp() 运行时换算(见 utils/responsive.ts);
 * `:active` 伪类 → Pressable 的 pressed style 回调。
 *
 * ⭐ 阶段 2 要从这份代码里学到的只有一个模式:「受控展示组件」
 *   数据靠 props 进(items),事件靠回调出(onSelect)。
 *   组件自己不知道也不关心“点了之后会发生什么” —— 这就是 React 的单向数据流,
 *   相当于 Vue 的 props down / emit up,只不过 emit 就是一个直接传进来的函数。
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BrandColors } from '@/constants/theme';
import { rp } from '@/utils/responsive';
import type { ActionItem } from '@/types/protocol';

/**
 * props 类型习惯上以 `组件名 + Props` 命名并 export,方便父组件引用/单测。
 * - `items?:` 可选,所以函数参数里写了默认值 `items = []`,避免下面 `.map` 报空指针
 *   (React 没有 Vue 那种模板里 `?.` 也能容错的便利,默认值/可选链要自己写清)
 * - `onSelect: (item: ActionItem) => void` 是一个函数类型的 prop。把“回调签名”
 *   写在类型里,就是 React 组件对外声明事件的正规方式(取代 Vue 的 defineEmits)。
 */
export type ActionChipsProps = {
  /** actions block 的 items 数组:[{ label, prompt }] */
  items?: ActionItem[];
  onSelect: (item: ActionItem) => void;
};

export function ActionChips({ items = [], onSelect }: ActionChipsProps) {
  return (
    <View style={styles.wrap}>
      {/* ⭐ 列表渲染就是数组方法 map 返回 JSX,没有 v-for。
          - key 是 React 用来“对比前后两列表”的身份标识,必写,
            否则控制台会告警;列表会重排/增删时尽量用稳定 id 而不是 index。
          - `onPress={() => onSelect(item)}` 传的是一个**函数**,不是调用结果。
            写成 `onPress={onSelect(item)}` 就是渲染时立即执行了,是新手第一号坑。
          - `flexWrap: 'wrap'` + gap 就是 CSS 同名字段,RN 支持得比较好。 */}
      {items.map((item, index) => (
        <Pressable
          key={index}
          onPress={() => onSelect(item)}
          // style 回调里 `pressed && styles.chipPressed`:
          // pressed 为 false 时表达式是 false,React 会自动忽略数组里的 false/null/undefined,
          // 所以“&& 串联可选样式”是 React/RN 里代替动态 class 的固定句式。
          style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}>
          {/* RN 的规矩:所有文字必须装在 <Text> 里,不能直接写在 <View> 中,
              否则真机上直接报错/不显示(写惯 Web/Vue 的人最容易忘)。 */}
          <Text style={styles.chipText}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: rp(16),
    marginVertical: rp(16),
  },
  chip: {
    paddingVertical: rp(14),
    paddingHorizontal: rp(28),
    backgroundColor: BrandColors.chipBg,
    borderWidth: rp(2),
    borderColor: BrandColors.primaryBorder,
    borderRadius: rp(40),
  },
  chipPressed: {
    backgroundColor: BrandColors.primaryActive,
  },
  chipText: {
    fontSize: rp(25),
    color: BrandColors.primary,
  },
});
