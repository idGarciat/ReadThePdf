import { Easing } from 'react-native-reanimated';

/**
 * Motion is purposefully narrow: press feedback, sheet entrances and the two
 * reader fades. Everything runs on the UI thread through Reanimated.
 */
export const Duration = {
  press: 120,
  fade: 180,
  sheetIn: 300,
  sheetOut: 200,
  progress: 240,
} as const;

export const Ease = {
  out: Easing.bezier(0.23, 1, 0.32, 1),
  inOut: Easing.bezier(0.77, 0, 0.175, 1),
  sheet: Easing.bezier(0.32, 0.72, 0, 1),
} as const;

export const SheetSpring = {
  duration: Duration.sheetIn,
  dampingRatio: 0.92,
} as const;

/** How far the bottom sheet starts below its resting position. */
export const SHEET_OFFSET = 420;
