import type { ReactNode } from 'react';
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Duration, Ease } from '@/constants/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableScaleProps = Omit<
  PressableProps,
  'style' | 'onPressIn' | 'onPressOut' | 'children'
> & {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Keep it subtle: 0.95–0.98. */
  scaleTo?: number;
  onPressIn?: PressableProps['onPressIn'];
  onPressOut?: PressableProps['onPressOut'];
};

/**
 * Pressable with a UI-thread scale on press-in. Feedback starts on touch-down,
 * not on release, so the interface answers immediately.
 */
export function PressableScale({
  style,
  scaleTo = 0.975,
  onPressIn,
  onPressOut,
  disabled = false,
  children,
  ...rest
}: PressableScaleProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = (event: GestureResponderEvent) => {
    if (!disabled) {
      scale.set(
        withTiming(scaleTo, {
          duration: Duration.press,
          easing: Ease.out,
          reduceMotion: ReduceMotion.System,
        })
      );
    }

    onPressIn?.(event);
  };

  const handlePressOut = (event: GestureResponderEvent) => {
    scale.set(
      withTiming(1, {
        duration: Duration.press,
        easing: Ease.out,
        reduceMotion: ReduceMotion.System,
      })
    );

    onPressOut?.(event);
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      pressRetentionOffset={12}
      style={[style, animatedStyle]}>
      {children}
    </AnimatedPressable>
  );
}
