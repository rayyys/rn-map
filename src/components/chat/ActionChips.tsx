/**
 * 快捷追问 / 演示建议胶囊按钮组
 * - actions block 渲染器,点击胶囊即以对应 prompt 发起新一轮对话
 *
 * 迁移说明:对照 mapdemo2/src/components/chat/ActionChips.vue 逐属性换算,
 * rpx 全部走 rp() 运行时换算(见 utils/responsive.ts);
 * `:active` 伪类 → Pressable 的 pressed style 回调。
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BrandColors } from '@/constants/theme';
import { rp } from '@/utils/responsive';
import type { ActionItem } from '@/types/protocol';

export type ActionChipsProps = {
  /** actions block 的 items 数组:[{ label, prompt }] */
  items?: ActionItem[];
  onSelect: (item: ActionItem) => void;
};

export function ActionChips({ items = [], onSelect }: ActionChipsProps) {
  return (
    <View style={styles.wrap}>
      {items.map((item, index) => (
        <Pressable
          key={index}
          onPress={() => onSelect(item)}
          style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}>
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
