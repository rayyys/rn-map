/**
 * Metro 配置(Expo SDK 58 / RN 0.88)
 * ---------------------------------------------------------------------------
 * 唯一目的:绕开 tslib@2.3.0 + Metro package exports 解析的运行时互操作坑。
 *
 * 现象:development build 真机启动即崩
 *   `Cannot read property '__extends' of undefined` @ tslib/modules/index.js:27
 *   调用链 EChartCard.tsx → @wuba/react-native-echarts/svgChart → echarts → zrender/lib/Handler.js
 *
 * 根因:tslib@2.3.0 的 package.json exports 为
 *   "." : { module: "./tslib.es6.js", import: "./modules/index.js", default: "./tslib.js" }
 * RN 0.88 的 Metro 启用了 exports 解析,`import { __extends } from "tslib"` 命中 import 条件
 * → modules/index.js,而该文件用 `import tslib from '../tslib.js'` 对 UMD 版做 default 导入,
 * Metro 的 CJS↔ESM interop 让 default 为 undefined,解构 __extends 即崩。
 * zrender/echarts 精确 pin 了 tslib@2.3.0,顶层升级会被 npm 再嵌一份 2.3.0,治不了本;
 * 故在项目级把裸 "tslib" 直接解析到纯 ESM 具名导出的 tslib.es6.js(具名导入天然匹配,无 default 问题)。
 *
 * 约束:不改 node_modules、不碰原生目录,符合 AGENTS.md 的 CNG 规则。
 */
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

const TSLIB_ESM = path.resolve(__dirname, 'node_modules/tslib/tslib.es6.js');

const defaultResolve = config.resolver.resolveRequest;

config.resolver.resolveRequest = (ctx, moduleName, platform) => {
  // 仅重定向裸包名 "tslib"(含其子路径按需可扩展),其余走 Metro 默认解析
  if (moduleName === 'tslib') {
    return { filePath: TSLIB_ESM, type: 'sourceFile' };
  }
  if (defaultResolve) {
    return defaultResolve(ctx, moduleName, platform);
  }
  return ctx.resolveRequest(ctx, moduleName, platform);
};

module.exports = config;
