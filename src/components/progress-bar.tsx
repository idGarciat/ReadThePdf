import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Duration, Ease } from '@/constants/motion';

type ProgressBarProps = {
  progress: number;
  color: string;
  trackColor: string;
  height?: number;
  /** Use only for a single, meaningful entrance (e.g. the continue-reading band). */
  animateOnMount?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function ProgressBar({
  progress,
  color,
  trackColor,
  height = 2,
  animateOnMount = false,
  style,
}: ProgressBarProps) {
  const clamped = Math.min(1, Math.max(0, progress));
  const scale = useSharedValue(animateOnMount ? 0 : clamped);

  useEffect(() => {
    scale.set(
      withTiming(clamped, {
        duration: Duration.progress,
        easing: Ease.out,
        reduceMotion: ReduceMotion.System,
      })
    );
  }, [clamped, scale]);

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: scale.get() }],
  }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[
        styles.track,
        { height, borderRadius: height / 2, backgroundColor: trackColor },
        style,
      ]}>
      <Animated.View
        style={[
          styles.fill,
          { backgroundColor: color },
          fillStyle,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    transformOrigin: 'left',
  },
});
