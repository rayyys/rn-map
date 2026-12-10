# mapdemo2 → ai-map-app 复刻 · §9 验收清单回归对照表

> 对应方案文档 Phase 7 交付物：对照 `mapdemo2/uniapp_agent_chart_demo_spec_v2.md` §9
> 「验收检查清单（按当前实现修订）」逐条走查。
>
> 说明：本表为**代码级（静态）走查**结论。凡标注「🔴 需真机」的项，需在 development build
> （`expo run:android` / `expo run:ios`，Node 22 环境）里跑通后方可在正式汇报中表述为「已验证」，
> 与 mapdemo2 §10「装包实测记录缺失 → 不要表述为已真机验证闭环」同一纪律。
>
> 静态基线：`npx tsc --noEmit` = 0、`npx eslint src` = 0、`expo export --platform android`（Node 22）打包通过（2794 modules）、`expo prebuild --platform android` 后 `<queries>` 正确注入根级。

## 一、§9 逐条走查

| # | §9 验收项 | RN 实现位置 | 静态走查结论 | 真机待验 |
| :- | :-- | :-- | :-- | :-- |
| 1 | 对话闭环与中断：思考态→流式→区块进场；停止后展示「思考已手动停止」、迟到响应丢弃、发送锁复位、活跃窗口收敛、可继续提问 | `hooks/useChatSession.ts`（`sendMessage`/`onStop`/`finishAssistantMessage`/`pruneActiveCharts`） | ✅ 思考态占位 + `sleep(600)` 并行；`onStop` 置 `stoppedIdsRef` + `interrupted` + `setSending(false)` + `pruneActiveCharts`；`onChunk`/`finish` 双查 `stoppedIdsRef`/`sessionSeqRef` 丢弃迟到帧 | 🟡 时序观感 |
| 2 | 返回首页：就地回欢迎态（清空消息/输入、无报错）；流式中点收口在途请求且旧响应不污染新会话；欢迎态再点仅 toast「已在首页」 | `useChatSession.ts#onBackHome` | ✅ 无第二页故不做空跳转；`sessionSeqRef+1` + 标记在途消息 `stopped` + `setMessages([])`；`messages.length===0` 时 `showToast('已在首页')` | 🟡 |
| 3 | 混合消息流：Markdown + 宽表横滑不撑破气泡 + 图表卡 + 地图卡 + 胶囊同条混排 | `components/chat/MessageItem.tsx`、`MarkdownBlock.tsx`（`rules.table` 外层 `ScrollView horizontal`）、`index.tsx` renderChart/renderLocation | ✅ 混排渲染齐全；宽表套横向 ScrollView 对应 mapdemo2 `scroll-view scroll-x` | 🟡 窄屏不溢出 |
| 4 | 两种下钻交付模式：`DRILL_MODE` 改 async/inline 三层下钻行为/数字一致；inline 面包屑回退零请求、无 loading 遮罩 | `services/agentService.ts`（`DRILL_MODE='inline'`）、`hooks/useChartDrillDown.ts` / `.inline.ts` | ✅ 两 hook 同构契约（`drillDown: boolean \| Promise<boolean>`）；内联版 `detailMap` 用 `useMemo` 从 `chartBlock.details` 派生，回退不发请求 | 🟡 数字一致性 |
| 5 | 下钻状态机：面包屑跨级秒回；连续点击不压重复层级（三入口锁）；叶子柱仅高亮进摘要；占位激活后停原层级（缓存存活） | `components/chart/DrillChartCard.tsx` + 两 hook（`drillStack`/`cacheMapRef`） | ✅ `drillStack` 不可变更新 + 入口锁；`cacheMapRef` 用 `useRef(Map)` 不触发重渲染保活 | 🟡 |
| 6 | App 真机图表：无空白、无拉伸（尺寸/dpr 显式传入）；下钻切换无残留坐标轴与按压高亮 | `components/chart/EChartCard.tsx`（`getChartSize` 轮询 + `echarts.init(...,{width,height})`；`option` 含 `emphasis.disabled`/`axisPointer.show:false`）、`DrillChartCard.tsx`（统一 `hostKey` dispose+init） | ✅ 照搬 §6.4 硬约束；RN 无 uni 逻辑/视图分层，直接显式传宽高 | 🔴 需真机 |
| 7 | App 真机点击链路：点击柱体→信箱写入→逻辑层 70ms 内派发→下钻生效 | `EChartCard.tsx`（`chart.on('click', ...)` 单通道） | ⚠️ **契约适配**：mapdemo2 的 `clickMailbox`/`plus.storage` 双通道是绕开 uni-app 逻辑层/视图层分离的专用补丁，RN 无此分层（方案文档 §5.3 决定整体不复刻），压平为 SVG 同 JS 上下文单通道直派 | 🔴 需真机 |
| 8 | 内嵌地图卡片：滚动流畅无层级遮挡；上半区预览图可点（等价查看位置）；下半区文字/空白不响应点击；两个按钮各自生效 | `components/chat/EmbeddedMapCard.tsx`（纯 `View`+`expo-image`，禁用原生 `<map>`；预览区整块 `Pressable`→`view`，两按钮 `view`/`navi`） | ✅ 信息区文字非热区；`aspectRatio:16/9` 替代 CSS padding-bottom 技巧 | 🟡 滚动流畅度 |
| 9 | 静态地图出图：`staticMapUrl` 能真出图（高德）；key 置空/断网回退本地兜底；两种情况**均不叠加 CSS 针**（无双钉） | `EmbeddedMapCard.tsx`（`mapSrc`/`showOverlayMarker` + `LOCAL_FALLBACK_HAS_MARKER=true`）、`utils/staticMapUrl.ts` | ✅ 判据为「当前底图有没有钉」而非「有没有 URL」；本地兜底图自带官方红针，回退时 `showOverlayMarker=false` | 🔴 出图/断网回退 |
| 10 | 外部地图唤起：必弹 ActionSheet（装了高德也不短路）；查看位置落各家标注点、去导航停路线规划；腾讯能定位；Android 末项交系统地图；未安装/非 App 端开高德网页版无偏移 | `utils/mapLauncher.ts`（`openExternalMap`/`MAP_APPS` 逐字段照搬）+ `app.json` iOS `LSApplicationQueriesSchemes` + `app-plugins/withAndroidMapQueries.ts`（Android `<queries>`，prebuild 已验证注入） | ✅ 探测→ActionSheet→唤起→降级链路完整；`geo:` 兜底 + `Linking.openURL` 偏差已在文件注释说明；平台可见性配置已落地并 prebuild 校验 | 🔴 需真机（Android 11+ 可见性/iOS scheme/腾讯定位） |
| 11 | 协议归一：后端返回标准 blocks 数组 / 单段 Markdown / 两者混排，渲染层零改动 | `types/protocol.ts`（`Block` 联合 / `RenderBlock`）、`markdownParser.ts`、`useChatSession.ts` blocks 组装 | ✅ 三种入站在服务层归一为 `RenderBlock[]`，渲染层按 type 分派 | 🟡 |
| 12 | 一键切真实后端：`USE_MOCK=false` 后接口路径与字段可用 | `services/agentService.ts`（`USE_MOCK=true` 默认，`API_BASE` 预留，超时 + try/catch 的 fetch 封装） | ✅ 共协议一键切换；**已修复** mapdemo2 §10「服务层无任何 try/catch」遗留（RN 侧补 `fetchWithTimeout`，失败抛错交调用方 catch） | 🔴 需真实接口 |

## 二、有意偏差 / 修复记录（相对 mapdemo2）

| 项 | mapdemo2 现状 | RN 侧处置 | 依据 |
| :-- | :-- | :-- | :-- |
| 点击信箱双通道 | `utils/clickMailbox.js` + `#ifdef APP-PLUS` | 不复刻，压平为单通道 `chart.on('click')` | 方案文档 §5.3 |
| 服务层错误处理 | 无 try/catch（§10 遗留风险） | 补 `fetchWithTimeout` + 出口抛错 | 方案文档 Phase 2 |
| 返回首页图标 `<` | 孤立字符，样式悬空（§10，用户决定 Demo 阶段不修） | 同样保留 `&lt;` 文案，不做「改进」，守复刻范围纪律 | §10 + 复刻而非改进 |
| 锚点日期选择器 | `picker` 整段注释停用，`anchorTime` 唯一写入点不可达 | 同步不实现，`DEFAULT_ANCHOR` 固定 | 方案文档 Phase 7 |
| `cacheMap` 无上限 | 实例私有 Map，不失效（§10） | 沿用（Mock 阶段等价），接真实后端前需加 LRU | §10 |
| 下钻状态机两版重复 | 异步/同步同构重复（为保 API 同构） | 保留同构，改任一版栈操作须同步另一版 | §10 |
| 地图明文 key | 源码明文 `TENCENT_KEY`/`AMAP_KEY` | 本期沿用（决策①），仓库公开/换环境前须迁移环境变量并轮换 | §6.1 / §10 |

## 三、结论与后续动作

- **代码级（可静态判定）项全部通过**，`tsc`/`eslint`/`expo export`/`expo prebuild` 四项基线全绿。
- **真机相关项（第 6/7/9/10/12 及观感类）** 统一标记 🔴/🟡，需在 development build 中逐项跑通；本环境未做 `expo run`，正式汇报前不得表述为「已真机验证闭环」。
- 联调时优先执行方案文档 §5.4 建议：**先打印每个 scheme 的 `canOpenURL` 结果**确认 Android `<queries>` / iOS `LSApplicationQueriesSchemes` 可见性生效，再点按钮，避免「点了没反应」的隐蔽坑。
