/**
 * Markdown 渲染组件(React Native 版)
 * - react-native-markdown-display 内部已自带 markdown-it 解析(不依赖 mp-html 那种
 *   「先转 HTML 再渲染」的二段式,原生直接吃 Markdown 源码)
 * - 表格外层包一层横向 ScrollView:单元格不换行,避免窄屏撑破聊天气泡
 *   (对应 mapdemo2 MarkdownBlock.vue 的 <scroll-view scroll-x> + tagStyle.table
 *   `width: max-content; min-width: 100%`)
 * - 流式打字机期间 content 每 30ms 变一帧,60ms 解析节流逻辑等价迁移:
 *   useRef 存 lastParseAt/pendingTimer,useEffect 监听 content 变化触发节流
 *
 * 迁移说明:tagStyle 逐条换算为 markdownStyles 对象,字号/rpx 值全部过 rp()。
 */
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Markdown from 'react-native-markdown-display';
import { BrandColors } from '@/constants/theme';
import { rp } from '@/utils/responsive';

export type MarkdownBlockProps = {
  /** Markdown 文本(流式输出时为部分文本) */
  content?: string;
};

/** 解析节流窗口(ms) */
const PARSE_THROTTLE = 60;

export function MarkdownBlock({ content = '' }: MarkdownBlockProps) {
  // 流式期间 content 每 30ms 变一帧,而每次变化都要整篇重解析 + 节点树重建
  // (正文含表格时最贵),合并到最多每 60ms 一次:前缘立即出、后缘计时器兜底,
  // 停止增长后一定会追平最新文本(最坏延迟 60ms)。
  const [renderedContent, setRenderedContent] = useState(content);
  // 初始为 0(而非 Date.now()):避免在 render 阶段调用不纯函数,
  // 首次 content 变化时 Date.now() - 0 必然大于阈值,wait 为负数,会直接触发一次立即解析
  const lastParseAt = useRef(0);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const parseNow = () => {
      lastParseAt.current = Date.now();
      setRenderedContent(content);
    };
    const wait = PARSE_THROTTLE - (Date.now() - lastParseAt.current);
    if (wait <= 0) {
      if (pendingTimer.current) {
        clearTimeout(pendingTimer.current);
        pendingTimer.current = null;
      }
      parseNow();
    } else if (!pendingTimer.current) {
      pendingTimer.current = setTimeout(() => {
        pendingTimer.current = null;
        parseNow();
      }, wait);
    }
  }, [content]);

  useEffect(
    () => () => {
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
    },
    []
  );

  return (
    <View style={styles.block}>
      <Markdown style={markdownStyles} rules={rules}>
        {renderedContent}
      </Markdown>
    </View>
  );
}

/** 宽表格横滑:覆盖默认 table 规则,外层套 ScrollView(对应 mapdemo2 的 scroll-view scroll-x) */
const rules = {
  table: (node: any, children: any, _parent: any, styles: any) => (
    <ScrollView key={node.id} horizontal showsHorizontalScrollIndicator={false} style={styles.tableWrapper}>
      <View>{children}</View>
    </ScrollView>
  ),
};

const markdownStyles = StyleSheet.create({
  heading3: {
    fontSize: rp(30),
    fontWeight: '600',
    color: BrandColors.textPrimary,
    marginTop: rp(8),
    marginBottom: rp(8),
  },
  paragraph: {
    fontSize: rp(26),
    lineHeight: rp(26) * 1.7,
    color: BrandColors.textBody,
    marginTop: rp(10),
    marginBottom: rp(10),
  },
  strong: {
    color: BrandColors.textPrimary,
    fontWeight: '600',
  },
  em: {
    color: BrandColors.textBody,
  },
  // tableWrapper 供自定义 rules.table 的 ScrollView 使用(不参与 StyleSheet 默认键名)
  table: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BrandColors.border,
    marginVertical: rp(14),
    flexDirection: 'column',
  },
  tableWrapper: {
    // 供 rules.table 使用
  } as any,
  thead: {
    backgroundColor: BrandColors.bg,
    flexDirection: 'row',
  },
  th: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BrandColors.border,
    paddingVertical: rp(12),
    paddingHorizontal: rp(22),
    backgroundColor: BrandColors.bg,
    fontWeight: '600',
    color: BrandColors.textPrimary,
    textAlign: 'left',
    flexShrink: 0,
  },
  tr: {
    flexDirection: 'row',
  },
  td: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BrandColors.border,
    paddingVertical: rp(12),
    paddingHorizontal: rp(22),
    color: BrandColors.textBody,
    flexShrink: 0,
  },
  bulletedList: {
    paddingLeft: rp(36),
    marginVertical: rp(10),
  },
  orderedList: {
    paddingLeft: rp(40),
    marginVertical: rp(10),
  },
  listItem: {
    fontSize: rp(26),
    lineHeight: rp(26) * 1.7,
    color: BrandColors.textBody,
  },
  link: {
    color: BrandColors.primary,
  },
  blockquote: {
    borderLeftWidth: rp(6),
    borderLeftColor: BrandColors.primary,
    backgroundColor: BrandColors.primarySoft,
    paddingVertical: rp(12),
    paddingHorizontal: rp(20),
    marginVertical: rp(12),
    color: BrandColors.textMuted,
  },
  code: {
    backgroundColor: BrandColors.inputBg,
    borderRadius: rp(6),
    paddingHorizontal: rp(10),
    paddingVertical: rp(2),
    fontSize: rp(24),
  },
  codeBlock: {
    backgroundColor: '#F7F8FA',
    borderRadius: rp(10),
    padding: rp(16),
    overflow: 'hidden',
  },
  codeInline: {
    backgroundColor: BrandColors.inputBg,
    borderRadius: rp(6),
    paddingHorizontal: rp(10),
    paddingVertical: rp(2),
    fontSize: rp(24),
  },
});

const styles = StyleSheet.create({
  block: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: rp(8),
  },
});
