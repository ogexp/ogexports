import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, View, ViewStyle, type ViewProps } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';

export const MOTION = {
  micro: 130,
  component: 210,
  modal: 300,
  page: 280,
  easeOut: (value: number) => 1 - Math.pow(1 - value, 3),
  pressScale: 0.975,
  revealY: 8,
  revealStagger: 24,
  staggerCap: 120,
  modalScale: 0.98,
  spring: { damping: 22, stiffness: 220 },
  successSpring: { damping: 16, stiffness: 190 },
  haptics: { micro: 'selection', action: 'light', success: 'success', error: 'error' },
} as const;

export function motionHaptic(kind: 'micro' | 'action' | 'success' | 'error') {
  if (Platform.OS === 'web') return;
  const feedback = kind === 'micro'
    ? Haptics.selectionAsync()
    : kind === 'action'
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
  void feedback.catch(() => undefined);
}

type MotionContextValue = {
  reduceMotion: boolean;
  motionSettingsReady: boolean;
  setReduceMotionPreference: (value: boolean) => Promise<void>;
  reduceMotionPreference: boolean;
};

const MotionContext = createContext<MotionContextValue | null>(null);
const storageKey = 'og-investor-reduce-motion';

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [reduceMotionPreference, setPreference] = useState(false);
  const [preferenceKnown, setPreferenceKnown] = useState(false);
  const [systemSetting, setSystemSetting] = useState(false);
  const [systemSettingKnown, setSystemSettingKnown] = useState(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storageKey).then(value => {
      if (active) {
        setPreference(value === 'true');
        setPreferenceKnown(true);
      }
    }).catch(() => { if (active) setPreferenceKnown(true); });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) {
        setSystemSetting(value);
        setSystemSettingKnown(true);
      }
    }).catch(() => { if (active) setSystemSettingKnown(true); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      setSystemSetting(value);
      setSystemSettingKnown(true);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const value = useMemo<MotionContextValue>(() => ({
    reduceMotion: Boolean(!systemSettingKnown || !preferenceKnown || systemSetting || reduceMotionPreference),
    motionSettingsReady: systemSettingKnown && preferenceKnown,
    reduceMotionPreference,
    setReduceMotionPreference: async (enabled: boolean) => {
      setPreference(enabled);
      try {
        await AsyncStorage.setItem(storageKey, String(enabled));
      } catch {
        // The preference still applies for this session if device storage is unavailable.
      }
    },
  }), [systemSetting, systemSettingKnown, preferenceKnown, reduceMotionPreference]);

  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

/** Decorative surfaces also appear in recovery UI outside app providers. */
export function useOptionalMotion() {
  return useContext(MotionContext);
}

export function useMotion() {
  const value = useOptionalMotion();
  if (!value) throw new Error('useMotion must be used inside MotionProvider.');
  return value;
}

export function usePressMotion(enabled = true) {
  const { reduceMotion } = useMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const onPressIn = React.useCallback(() => {
    scale.value = !enabled || reduceMotion
      ? 1
      : withSpring(MOTION.pressScale, MOTION.spring);
  }, [enabled, reduceMotion, scale]);
  const onPressOut = React.useCallback(() => {
    scale.value = !enabled || reduceMotion ? 1 : withSpring(1, MOTION.spring);
  }, [enabled, reduceMotion, scale]);

  return { animatedStyle, onPressIn, onPressOut };
}

export function MotionReveal({ children, delay = 0, style, testID, pointerEvents }: {
  children: React.ReactNode;
  delay?: number;
  style?: ViewStyle;
  testID?: string;
  pointerEvents?: ViewProps['pointerEvents'];
}) {
  const { reduceMotion } = useMotion();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(opacity);
      opacity.value = 1;
      return;
    }
    opacity.value = withDelay(Math.max(0, delay), withTiming(1, {
      duration: MOTION.component,
      easing: Easing.out(Easing.cubic),
    }));
    return () => cancelAnimation(opacity);
  }, [delay, opacity, reduceMotion]);

  return <Animated.View testID={testID} pointerEvents={pointerEvents} style={[style, animatedStyle]}>{children}</Animated.View>;
}

export function MotionProgress({ value, height = 6, color, trackColor, style, accessibilityLabel }: {
  value: number;
  height?: number;
  color: string;
  trackColor: string;
  style?: ViewStyle;
  accessibilityLabel?: string;
}) {
  const { reduceMotion } = useMotion();
  const colors = useColors();
  const bounded = Math.max(0, Math.min(100, value));
  const progress = useSharedValue(0);
  const previous = React.useRef<number | null>(null);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: progress.value }],
  }));

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(progress);
      progress.value = bounded / 100;
      previous.current = bounded;
      return;
    }
    const from = previous.current ?? 0;
    progress.value = from / 100;
    progress.value = withTiming(bounded / 100, {
      duration: MOTION.component,
      easing: Easing.out(Easing.cubic),
    });
    previous.current = bounded;
    return () => cancelAnimation(progress);
  }, [bounded, progress, reduceMotion]);
  return <View accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 0, max: 100, now: bounded }}
    style={[{ height, borderRadius: height, backgroundColor: trackColor || colors.border, overflow: 'hidden' }, style]}>
    {reduceMotion
      ? <View style={{ width: `${bounded}%`, height: '100%', borderRadius: height, backgroundColor: color }} />
      : <Animated.View style={[{
          width: '100%',
          height: '100%',
          borderRadius: height,
          backgroundColor: color,
          transformOrigin: 'left center',
        }, animatedStyle]} />}
  </View>;
}
