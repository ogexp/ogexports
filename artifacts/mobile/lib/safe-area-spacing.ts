import { Platform, type DimensionValue } from 'react-native';

type SafeAreaEdge = 'top' | 'right' | 'bottom' | 'left';

/**
 * Use CSS environment insets on web and the measured native inset elsewhere.
 * React Native's style types do not yet model CSS `env()` values.
 */
export function safeAreaSpacing(
  edge: SafeAreaEdge,
  inset: number,
  options: { minimum?: number; extra?: number } = {},
): DimensionValue {
  const minimum = options.minimum ?? 0;
  const extra = options.extra ?? 0;

  if (Platform.OS === 'web') {
    const cssInset = `env(safe-area-inset-${edge}, 0px)`;
    const base = minimum > 0 ? `max(${cssInset}, ${minimum}px)` : cssInset;
    return (extra > 0 ? `calc(${base} + ${extra}px)` : base) as DimensionValue;
  }

  return Math.max(inset, minimum) + extra;
}
