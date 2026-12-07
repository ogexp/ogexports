import React from 'react';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { GlassLayers } from '@/components/GlassSurface';
import { useColors } from '@/hooks/useColors';
import { MOTION, MotionReveal } from '@/lib/motion';

export const buyerSupportModes = [
  { value: 'chat', label: 'Live chat', description: 'Message our support team', icon: 'message-circle' },
  { value: 'help', label: 'Help Center', description: 'Guides and account help', icon: 'help-circle' },
  { value: 'tickets', label: 'Tickets', description: 'Requests and status updates', icon: 'file-text' },
] as const;

export type BuyerSupportMode = typeof buyerSupportModes[number]['value'];

export function BuyerSupportOptions({ onSelect }: { onSelect: (mode: BuyerSupportMode) => void }) {
  const colors = useColors();

  return <>
    <View style={{ overflow: 'hidden', borderRadius: 26, marginBottom: 19, shadowColor: colors.shadowColor, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 9 }, elevation: 5 }}>
      <LinearGradient
        colors={[colors.balanceCardStart, colors.balanceCardEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ minHeight: 170, justifyContent: 'flex-end', padding: 20 }}
      >
        <View
          pointerEvents="none"
          style={{ position: 'absolute', width: 170, height: 170, right: -45, top: -70, borderRadius: 100, borderWidth: 1, borderColor: colors.balanceCardText, opacity: 0.16 }}
        />
        <View
          pointerEvents="none"
          style={{ position: 'absolute', width: 120, height: 120, right: 5, top: -46, borderRadius: 80, borderWidth: 1, borderColor: colors.balanceCardText, opacity: 0.1 }}
        />
        <View style={{ width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSurface, marginBottom: 16 }}>
          <Feather name="life-buoy" size={21} color={colors.accentForeground} />
        </View>
        <Text style={{ color: colors.balanceCardText, fontSize: 22, fontWeight: '800', letterSpacing: -0.3 }}>
          How can we help?
        </Text>
        <Text style={{ color: colors.balanceCardText, opacity: 0.82, fontSize: 12, lineHeight: 18, marginTop: 6, maxWidth: 280 }}>
          Choose the support option that best fits your needs.
        </Text>
      </LinearGradient>
    </View>

    <View style={{ gap: 11 }}>
      {buyerSupportModes.map((option, index) => {
        const featured = option.value === 'chat';
        const iconBackground = featured
          ? colors.primary
          : option.value === 'tickets' ? colors.accentSurface : colors.lightGreen;
        const iconColor = featured ? colors.primaryForeground : option.value === 'tickets' ? colors.accentForeground : colors.primary;

        return <MotionReveal key={option.value} delay={Math.min(index * MOTION.revealStagger, MOTION.staggerCap)}>
          <Pressable
            testID={`buyer-support-option-${option.value}`}
            accessibilityRole="button"
            accessibilityLabel={`${option.label}. ${option.description}`}
            onPress={() => onSelect(option.value)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 13,
              padding: 15,
              minHeight: 91,
              borderRadius: 22,
              backgroundColor: colors.glassFill,
              borderWidth: 1,
              borderColor: colors.glassBorder,
              overflow: 'hidden',
              opacity: pressed ? 0.88 : 1,
              transform: [{ scale: pressed ? 0.985 : 1 }],
              shadowColor: colors.shadowColor,
              shadowOpacity: 0.08,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 5 },
              elevation: 2,
            })}
          >
            <GlassLayers tone={option.value === 'tickets' ? 'gold' : 'teal'} />
            <View style={{ width: 50, height: 50, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: iconBackground }}>
              <Feather name={option.icon} size={21} color={iconColor} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '800' }}>{option.label}</Text>
              <Text style={{ color: colors.mutedForeground, fontSize: 11, lineHeight: 16 }}>{option.description}</Text>
            </View>
            <View style={{ width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary }}>
              <Feather name="arrow-up-right" size={16} color={colors.primary} />
            </View>
          </Pressable>
        </MotionReveal>;
      })}
    </View>
  </>;
}
