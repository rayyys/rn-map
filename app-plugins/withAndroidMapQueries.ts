/**
 * 本地 config plugin:向合并后的 AndroidManifest.xml 注入 <queries> 包名声明
 * ---------------------------------------------------------------------------
 * 背景:Android 11+(targetSdk 30+)存在「包可见性」限制,未声明 <queries> 时
 * `Linking.canOpenURL('com.autonavi.minimap://')` 会恒返回 false 且不报错,
 * 导致 utils/mapLauncher.ts 的 isMapInstalled 探测不到已装地图(见方案文档 §5.4)。
 *
 * ⚠️ 纠正方案文档 §5.4 示例的两处错误(以 @expo/config-plugins 实际类型为准):
 *   1) <queries> 是 <manifest> 的直接子节点(与 <application> 同级),
 *      示例里的 `manifest.$application?.[0].queries` 层级错误,应为 `manifest.manifest.queries`;
 *   2) 每个 <package> 的结构是 `{ $: { 'android:name': pkg } }`,
 *      示例里的 `{ package: [pkg] }` 字符串数组无法被 XML 序列化。
 *
 * 注册方式:在 app.json 的 plugins 数组里加 "./app-plugins/withAndroidMapQueries",
 * CNG 下 expo prebuild / run 会自动应用,禁止手改生成出来的原生目录。
 */
import { withAndroidManifest, type ConfigPlugin } from 'expo/config-plugins';

/** 需要探测的外部地图包名,须与 mapLauncher.ts 的 MAP_APPS[].androidPkg 保持一致 */
const PACKAGES = ['com.autonavi.minimap', 'com.baidu.BaiduMap', 'com.tencent.map'];

const withAndroidMapQueries: ConfigPlugin = (config) =>
  withAndroidManifest(config, (cfg) => {
    const { manifest } = cfg.modResults;

    // queries 在类型上是必填,但空模板里运行时可能为 undefined,兜底成数组
    const queries = manifest.queries ?? [];
    // 汇总已声明的包名,做幂等处理(prebuild 重复执行不叠加)
    const existingNames = new Set<string>();
    for (const q of queries) {
      for (const p of q.package ?? []) {
        const name = p?.$?.['android:name'];
        if (name) existingNames.add(name);
      }
    }
    const missing = PACKAGES.filter((pkg) => !existingNames.has(pkg));

    if (missing.length > 0) {
      // 合并进首个 <queries> 节点(没有则新建),产出:
      //   <queries><package android:name="..."/>...</queries>
      const target = queries[0] ?? {};
      target.package = [
        ...(target.package ?? []),
        ...missing.map((pkg) => ({ $: { 'android:name': pkg } })),
      ];
      if (queries.length === 0) queries.push(target);
      manifest.queries = queries;
    }

    return cfg;
  });

export default withAndroidMapQueries;
