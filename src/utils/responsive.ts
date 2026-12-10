/**
 * rpx → dp 运行时换算工具
 * ---------------------------------------------------------------------------
 * mapdemo2(manifest.json `transformPx: false`)里 rpx 由 uni 运行时按
 * 「750rpx = 屏幕宽度」动态换算,不是固定 0.5px,样式迁移时必须逐条过 rp(),
 * 不要凭手感估 dp 值,否则在不同宽度机型上比例会失真(见方案文档 §5.1)。
 */
import { Dimensions } from 'react-native';

const SCREEN_W = Dimensions.get('window').width;
const BASE_W = 750; // 对齐 mapdemo2 transformPx:false 下 750rpx = 屏宽 的基准

/** 把 mapdemo2 SCSS 里的 rpx 数值换算成 RN 逻辑像素(dp) */
export const rp = (v: number) => (v * SCREEN_W) / BASE_W;

/** 屏幕宽度(dp),用于需要按屏宽百分比布局但不走 rpx 体系的场景 */
export const SCREEN_WIDTH = SCREEN_W;
