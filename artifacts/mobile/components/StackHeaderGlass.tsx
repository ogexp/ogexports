import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useAppPreferences } from '@/context/AppPreferencesContext';
import { useColors } from '@/hooks/useColors';
import { GlassLayers } from '@/components/GlassSurface';

/**
 * Native stack header backdrop. It stays inside the navigator's regular header
 * layout, while retaining a translucent branded surface on platforms without
 * the system Liquid Glass API.
 */
export function StackHeaderGlass() {
  const colors = useColors();
  const { resolvedAppearance } = useAppPreferences();
  const liquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();

  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.root]}>
      <LinearGradient
        colors={[colors.canvasWashTeal, colors.background, colors.canvasWashGold]}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {liquidGlass ? (
        <GlassView
          glassEffectStyle="regular"
          tintColor={colors.glassTintTeal}
          colorScheme={resolvedAppearance}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <>
          <BlurView
            intensity={Platform.OS === 'web' ? 38 : 48}
            tint={resolvedAppearance}
            experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
            style={StyleSheet.absoluteFill}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glassFill }]} />
        </>
      )}
      <GlassLayers />
      <View style={[StyleSheet.absoluteFill, styles.edge, { borderBottomColor: colors.glassEdge }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  edge: { borderBottomWidth: StyleSheet.hairlineWidth },
});
