import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { PressableScale } from '@/components/pressable-scale';
import { FontFamily, Radius, ReaderColors, Spacing } from '@/constants/theme';
import type { Book } from '@/types/library';

const TRAY_BASE_HEIGHT = 192;
const TRAY_SPRING = {
  duration: 320,
  dampingRatio: 0.9,
  reduceMotion: ReduceMotion.System,
} as const;

type ReaderTabsTrayProps = {
  tabs: Book[];
  activeBookId: string;
  open: boolean;
  /** The invisible grab area is only offered while the reader chrome is hidden. */
  showHandle: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (id: string) => void;
  onCloseTab: (id: string) => void;
};

export function ReaderTabsTray({
  tabs,
  activeBookId,
  open,
  showHandle,
  onOpenChange,
  onSelect,
  onCloseTab,
}: ReaderTabsTrayProps) {
  const insets = useSafeAreaInsets();
  const trayHeight = TRAY_BASE_HEIGHT + insets.bottom;
  const trayY = useSharedValue(trayHeight);
  const dragActive = useSharedValue(false);

  useEffect(() => {
    trayY.set(withSpring(open ? 0 : trayHeight, TRAY_SPRING));
  }, [open, trayHeight, trayY]);

  const trayStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: trayY.get() }],
  }));

  const settle = (nextOpen: boolean) => {
    // Spring back explicitly: releasing a drag that ends in the state the tray is
    // already in does not change `open`, so the effect above would not re-run.
    trayY.set(withSpring(nextOpen ? 0 : trayHeight, TRAY_SPRING));
    onOpenChange(nextOpen);

    if (nextOpen) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else {
      void Haptics.selectionAsync();
    }
  };

  const requestOpen = () => {
    if (open) {
      return;
    }

    onOpenChange(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const showGesture = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-24, 24])
    .onStart(() => {
      'worklet';
      dragActive.set(true);
    })
    .onUpdate((event) => {
      'worklet';
      trayY.set(Math.min(trayHeight, Math.max(0, trayHeight + event.translationY)));
    })
    .onEnd((event) => {
      'worklet';
      dragActive.set(false);
      const shouldOpen = event.translationY < -32 || event.velocityY < -500;
      scheduleOnRN(settle, shouldOpen);
    })
    .onFinalize((_event, success) => {
      'worklet';
      if (!success && dragActive.get()) {
        dragActive.set(false);
        scheduleOnRN(settle, trayY.get() < trayHeight * 0.6);
      }
    });

  const hideGesture = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-24, 24])
    .onStart(() => {
      'worklet';
      dragActive.set(true);
    })
    .onUpdate((event) => {
      'worklet';
      trayY.set(Math.max(0, event.translationY));
    })
    .onEnd((event) => {
      'worklet';
      dragActive.set(false);
      const shouldClose = event.translationY > 48 || event.velocityY > 450;
      scheduleOnRN(settle, !shouldClose);
    })
    .onFinalize((_event, success) => {
      'worklet';
      if (!success && dragActive.get()) {
        dragActive.set(false);
        scheduleOnRN(settle, trayY.get() < trayHeight * 0.6);
      }
    });

  return (
    <>
      {showHandle && !open && (
        <GestureDetector gesture={showGesture}>
          <View style={[styles.handleZone, { bottom: insets.bottom + 24 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mostrar pestañas abiertas"
              accessibilityHint="También puedes deslizar hacia arriba desde aquí"
              hitSlop={10}
              onPress={requestOpen}
              style={styles.handleTouch}>
              <View
                style={[
                  styles.handlePill,
                  {
                    backgroundColor: ReaderColors.borderStrong,
                  },
                ]}
              />
            </Pressable>
          </View>
        </GestureDetector>
      )}

      <GestureDetector gesture={hideGesture}>
        <Animated.View
          pointerEvents={open ? 'auto' : 'none'}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          style={[
            styles.tray,
            {
              height: trayHeight,
              paddingBottom: insets.bottom + Spacing.md,
              backgroundColor: ReaderColors.surface,
              borderTopColor: ReaderColors.borderStrong,
            },
            trayStyle,
          ]}>
          <View style={[styles.handle, { backgroundColor: ReaderColors.borderStrong }]} />

          <View style={styles.header}>
            <AppText style={styles.heading}>Pestañas abiertas</AppText>
            <AppText style={styles.count}>{tabs.length}</AppText>
            <View style={styles.spacer} />
            <IconButton
              name="chevron-down"
              accessibilityLabel="Ocultar pestañas"
              onPress={() => onOpenChange(false)}
              color={ReaderColors.textSecondary}
              size={20}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cards}>
            {tabs.map((tab) => {
              const active = tab.id === activeBookId;

              return (
                <PressableScale
                  key={tab.id}
                  accessibilityRole="tab"
                  accessibilityLabel={`${tab.title}, página ${tab.lastPage}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => onSelect(tab.id)}
                  scaleTo={0.98}
                  style={[
                    styles.card,
                    {
                      borderColor: active ? ReaderColors.accent : ReaderColors.border,
                      backgroundColor: active ? 'rgba(154, 199, 178, 0.10)' : 'rgba(240, 240, 233, 0.035)',
                    },
                  ]}>
                  <View style={styles.cardTop}>
                    <AppText style={[styles.page, active && styles.pageActive]}>
                      Página {tab.lastPage}
                    </AppText>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Cerrar ${tab.title}`}
                      hitSlop={10}
                      onPress={() => onCloseTab(tab.id)}
                      style={({ pressed }) => [styles.cardClose, pressed && styles.pressed]}>
                      <Ionicons name="close" size={14} color={ReaderColors.textMuted} />
                    </Pressable>
                  </View>
                  <AppText
                    numberOfLines={2}
                    style={[styles.cardTitle, active && styles.cardTitleActive]}>
                    {tab.title}
                  </AppText>
                </PressableScale>
              );
            })}
          </ScrollView>
        </Animated.View>
      </GestureDetector>
    </>
  );
}

const styles = StyleSheet.create({
  handleZone: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleTouch: {
    width: 132,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handlePill: {
    width: 42,
    height: 3,
    borderRadius: 2,
  },
  tray: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    width: 32,
    height: 3,
    borderRadius: 2,
    opacity: 0.8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  heading: {
    color: ReaderColors.text,
    fontFamily: FontFamily.display,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  count: {
    color: ReaderColors.textMuted,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11.5,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  spacer: {
    flex: 1,
  },
  cards: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xs,
  },
  card: {
    width: 156,
    height: 92,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.md,
    justifyContent: 'space-between',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  page: {
    color: ReaderColors.textMuted,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
    fontVariant: ['tabular-nums'],
  },
  pageActive: {
    color: ReaderColors.accent,
  },
  cardClose: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -4,
    marginTop: -4,
  },
  cardTitle: {
    color: ReaderColors.textSecondary,
    fontFamily: FontFamily.display,
    fontSize: 14,
    lineHeight: 18,
    letterSpacing: -0.1,
  },
  cardTitleActive: {
    color: ReaderColors.text,
  },
  pressed: {
    opacity: 0.6,
  },
});
