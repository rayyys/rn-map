/**
 * 回答框内嵌静态地图预览卡片(React Native 版,对应 mapdemo2/src/components/chat/EmbeddedMapCard.vue)
 * - 禁止使用原生 <map>:完全由 View + expo-image 构建,规避层级穿透、手势冲突与滚动卡顿
 * - 上半区:静态地图预览(16:9),优先用协议中的 staticMapUrl;为空或加载失败时回退本地底图,
 *   整块为单一点击热区,点击走「查看位置」(与下方按钮同一条 openExternalMap 链路)
 * - 定位大头针只在本地图里没有钉时叠加(判据是「当前底图有没有钉」,不是「有没有 URL」)
 * - 下半区:站点名称 / 地址 + 两个操作按钮(查看位置 / 去导航)
 *
 * 迁移说明:
 * - `<image src mode="aspectFill" @error>` → expo-image 的 `<Image source={{uri}} contentFit="cover" onError>`
 * - `hover-class` 按压态 → `Pressable` 的 `pressed` style 回调
 * - CSS `border-radius: 50% 50% 50% 0; transform: rotate(-45deg)` → RN 原生支持,直接照搬
 * - `linear-gradient` → expo-linear-gradient
 * - uni.showActionSheet / uni.showToast → 通过 useActionSheet() + MapLauncherUI 注入
 *   openExternalMap(见 utils/mapLauncher.ts 的 Phase 2 迁移说明)
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useActionSheet } from '@expo/react-native-action-sheet';

import { BrandColors } from '@/constants/theme';
import { openExternalMap, type MapMode } from '@/utils/mapLauncher';
import { rp } from '@/utils/responsive';
import { showToast } from '@/components/ui/Toast';
import type { LocationBlockData } from '@/types/protocol';

/**
 * 本地兜底底图
 * 这张图是高德静态地图 WebServiceAPI 的真实出图样例(600*300 scale=2, 224KB),
 * 中心已带官方红色大头针 —— 换图时若换成没有 marker 的底图,
 * 必须同步把下面的 LOCAL_FALLBACK_HAS_MARKER 改成 false,否则定位点会消失。
 * RN 侧 require 打包路径替换掉 uni 的 '/static/...' 运行时字符串路径(方案文档 §5.5)。
 */
const LOCAL_FALLBACK = require('@/assets/images/map-preview-sample-v2.png');
const LOCAL_FALLBACK_HAS_MARKER = true

export type EmbeddedMapCardProps = {
  /** location block 数据 */
  location: LocationBlockData;
};

export function EmbeddedMapCard({ location }: EmbeddedMapCardProps) {
  const { showActionSheetWithOptions } = useActionSheet();
  /** 协议图加载失败标记(staticMapUrl 指向出图接口时,key 权限不足会返回 JSON 而非图片) */
  const [imgFailed, setImgFailed] = useState(false);

  /** 优先协议中的 staticMapUrl,为空或加载失败时回退本地底图 */
  const mapSrc = !imgFailed && location.staticMapUrl ? { uri: location.staticMapUrl } : LOCAL_FALLBACK;

  /**
   * 是否叠加 CSS 大头针 —— 判据是「当前这张底图里有没有钉」,而不是「有没有 URL」
   * 回退到本地底图时图里已经有官方针,再叠一枚就会出现两枚针;
   * 站点名悬浮标签不受此开关影响:它属于卡片排版,不是地图数据。
   */
  const showOverlayMarker = useMemo(() => {
    if (imgFailed || !location.staticMapUrl) return !LOCAL_FALLBACK_HAS_MARKER;
    return !location.markerInImage;
  }, [imgFailed, location.staticMapUrl, location.markerInImage]);

  /** 外部地图唤起所需 UI 能力:ActionSheet 必须由组件树内的 hook 提供,Toast 走全局单例 */
  const ui = useMemo(
    () => ({
      showActionSheet: showActionSheetWithOptions,
      showToast: (message: string) => showToast(message),
    }),
    [showActionSheetWithOptions]
  );

  /** 按钮点击:mode = 'view' 查看位置(各家标注点) / 'navi' 导航(各家路线规划页) */
  function handleOpen(mode: MapMode) {
    void openExternalMap(location, mode, ui);
  }

  return (
    <View style={styles.mapCard}>
      {/* 地图预览区:整块为单一点击热区,点击走「查看位置」 */}
      <Pressable
        onPress={() => handleOpen('view')}
        style={({ pressed }) => [styles.mapPreview, pressed && styles.mapPreviewActive]}>
        <Image
          source={mapSrc}
          style={styles.mapImg}
          contentFit="cover"
          onError={() => setImgFailed(true)}
        />
        {/* 定位大头针 Marker:仅当后端声明图里没有 marker 时叠加 */}
        {showOverlayMarker && (
          <View style={styles.markerWrap}>
            <View style={styles.markerPin}>
              <View style={styles.markerDot} />
            </View>
            <View style={styles.markerShadow} />
          </View>
        )}
        {/* 站点名称悬浮标签 */}
        <View style={styles.siteTag}>
          <Text style={styles.siteTagText} numberOfLines={1}>
            {location.name}
          </Text>
        </View>
      </Pressable>

      {/* 站点信息与操作栏:两个按钮各自触发不同唤起模式 */}
      <View style={styles.mapInfo}>
        <View style={styles.infoLeft}>
          <Text style={styles.siteName} numberOfLines={1}>
            {location.name}
          </Text>
          <Text style={styles.siteAddr} numberOfLines={1}>
            {location.address}
          </Text>
        </View>
        <View style={styles.infoActions}>
          <Pressable
            onPress={() => handleOpen('view')}
            style={({ pressed }) => [styles.actBtn, styles.actBtnGhost, pressed && styles.actBtnPressed]}>
            <Text style={styles.actTextGhost}>查看位置</Text>
          </Pressable>
          <Pressable
            onPress={() => handleOpen('navi')}
            style={({ pressed }) => [styles.actBtn, pressed && styles.actBtnPressed]}>
            <LinearGradient
              colors={[BrandColors.primary, '#2E4FD8']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.actBtnPrimaryGradient}>
              <Text style={styles.actIcon}>➤</Text>
              <Text style={styles.actTextPrimary}>去导航</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapCard: {
    backgroundColor: '#ffffff',
    borderRadius: rp(20),
    overflow: 'hidden',
    marginVertical: rp(16),
    shadowColor: 'rgba(31, 45, 61, 0.08)',
    shadowOffset: { width: 0, height: rp(4) },
    shadowOpacity: 1,
    shadowRadius: rp(16),
    elevation: 2,
  },
  mapPreview: {
    width: '100%',
    // 固定宽高比 16:9:padding-bottom 技巧在 RN 里用 aspectRatio 更直接
    aspectRatio: 16 / 9,
    overflow: 'hidden',
  },
  mapPreviewActive: {
    opacity: 0.82,
  },
  mapImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  markerWrap: {
    position: 'absolute',
    left: '50%',
    top: '46%',
    transform: [{ translateX: -rp(22) }, { translateY: -rp(44) }],
    alignItems: 'center',
    zIndex: 2,
  },
  markerPin: {
    width: rp(44),
    height: rp(44),
    backgroundColor: BrandColors.markerRed,
    borderWidth: rp(6),
    borderColor: '#ffffff',
    borderTopLeftRadius: rp(22),
    borderTopRightRadius: rp(22),
    borderBottomRightRadius: rp(22),
    borderBottomLeftRadius: 0,
    transform: [{ rotate: '-45deg' }],
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: 'rgba(245, 63, 63, 0.35)',
    shadowOffset: { width: 0, height: rp(4) },
    shadowOpacity: 1,
    shadowRadius: rp(10),
    elevation: 3,
  },
  markerDot: {
    width: rp(12),
    height: rp(12),
    backgroundColor: '#ffffff',
    borderRadius: rp(6),
  },
  markerShadow: {
    width: rp(28),
    height: rp(8),
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
    borderRadius: rp(4),
    marginTop: rp(4),
  },
  siteTag: {
    position: 'absolute',
    left: '50%',
    top: '46%',
    transform: [{ translateX: rp(8) }, { translateY: rp(8) }],
    backgroundColor: 'rgba(29, 33, 41, 0.82)',
    borderRadius: rp(10),
    paddingVertical: rp(8),
    paddingHorizontal: rp(18),
    maxWidth: '60%',
    zIndex: 2,
  },
  siteTagText: {
    color: '#ffffff',
    fontSize: rp(22),
  },
  mapInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: rp(22),
    paddingHorizontal: rp(24),
  },
  infoLeft: {
    flex: 1,
    minWidth: 0,
    marginRight: rp(20),
  },
  siteName: {
    fontSize: rp(28),
    fontWeight: '600',
    color: BrandColors.textPrimary,
  },
  siteAddr: {
    marginTop: rp(6),
    fontSize: rp(23),
    color: BrandColors.textSecondary,
  },
  infoActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rp(12),
  },
  actBtn: {
    height: rp(60),
    borderRadius: rp(30),
    overflow: 'hidden',
  },
  actBtnPressed: {
    transform: [{ scale: 0.96 }],
    opacity: 0.88,
  },
  actBtnGhost: {
    backgroundColor: BrandColors.inputBg,
    justifyContent: 'center',
    paddingHorizontal: rp(22),
  },
  actTextGhost: {
    fontSize: rp(24),
    fontWeight: '500',
    color: BrandColors.textMuted,
  },
  actBtnPrimaryGradient: {
    height: rp(60),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: rp(22),
  },
  actIcon: {
    color: '#ffffff',
    fontSize: rp(22),
    marginRight: rp(6),
    transform: [{ rotate: '90deg' }],
    overflow: 'hidden',
  },
  actTextPrimary: {
    color: '#ffffff',
    fontSize: rp(24),
    fontWeight: '500',
  },
});
