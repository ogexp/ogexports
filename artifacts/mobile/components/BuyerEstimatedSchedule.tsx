import React from 'react';
import { Feather } from '@expo/vector-icons';
import { View } from 'react-native';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { useColors } from '@/hooks/useColors';

function cleanDate(value?: string): string {
  return value && value !== '—' ? value : '';
}

export function BuyerEstimatedSchedule({
  etd,
  eta,
  compact = false,
  showWhenEmpty = false,
}: {
  etd?: string;
  eta?: string;
  compact?: boolean;
  showWhenEmpty?: boolean;
}) {
  const colors = useColors();
  const departure = cleanDate(etd);
  const arrival = cleanDate(eta);
  if (!departure && !arrival && !showWhenEmpty) return null;

  const dates = [
    {
      code: 'ETD',
      label: 'Estimated departure',
      value: departure,
      icon: 'send' as const,
      testID: 'buyer-estimated-etd',
    },
    {
      code: 'ETA',
      label: 'Estimated arrival',
      value: arrival,
      icon: 'map-pin' as const,
      testID: 'buyer-estimated-eta',
    },
  ].filter(date => date.value || showWhenEmpty);

  return (
    <View testID="buyer-estimated-schedule" style={{ marginTop: compact ? 8 : 12 }}>
      {!compact ? (
        <Text style={{ color: colors.mutedForeground, fontSize: 9, fontWeight: '800', letterSpacing: 0.55, marginBottom: 7, textTransform: 'uppercase' }}>
          Estimated shipment dates
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {dates.map(date => (
          <View
            key={date.code}
            testID={date.testID}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: compact ? 48 : 64,
              paddingHorizontal: compact ? 8 : 10,
              paddingVertical: compact ? 7 : 9,
              borderRadius: compact ? 11 : 13,
              borderWidth: 1,
              borderColor: colors.glassEdge,
              backgroundColor: colors.secondary,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Feather name={date.icon} size={12} color={colors.primary} />
              <Text style={{ color: colors.primary, fontSize: compact ? 8 : 9, fontWeight: '900' }}>
                {date.code}
              </Text>
              <Text numberOfLines={1} style={{ flex: 1, color: colors.mutedForeground, fontSize: compact ? 8 : 9, fontWeight: '700' }}>
                {date.label}
              </Text>
            </View>
            <Text numberOfLines={1} style={{ color: date.value ? colors.foreground : colors.mutedForeground, fontSize: compact ? 10 : 12, fontWeight: '800', marginTop: 5 }}>
              {date.value || 'Not provided'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
