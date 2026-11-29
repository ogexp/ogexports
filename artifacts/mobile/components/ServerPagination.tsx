import React from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { useColors } from '@/hooks/useColors';
import type { ServerPageInfo } from '@/lib/server-pagination';

export function ServerPagination({
  pageInfo,
  loading = false,
  onPageChange,
  label = 'records',
  testID = 'server-pagination',
}: {
  pageInfo: ServerPageInfo | null;
  loading?: boolean;
  onPageChange: (page: number) => void;
  label?: string;
  testID?: string;
}) {
  const colors = useColors();
  if (!pageInfo || (!pageInfo.hasPrevious && !pageInfo.hasNext)) return null;

  const totalText = pageInfo.total == null ? '' : ` · ${pageInfo.total} ${label}`;

  return <View testID={testID} style={{
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 10,
    marginBottom: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  }}>
    <Pressable
      testID={`${testID}-previous`}
      accessibilityRole="button"
      accessibilityLabel="Previous page"
      accessibilityState={{ disabled: !pageInfo.hasPrevious || loading }}
      disabled={!pageInfo.hasPrevious || loading}
      onPress={() => onPageChange(Math.max(1, pageInfo.currentPage - 1))}
      style={{ minWidth: 40, minHeight: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary, opacity: !pageInfo.hasPrevious || loading ? 0.45 : 1 }}
    >
      <Feather name="chevron-left" size={18} color={colors.foreground} />
    </Pressable>
    <Text accessibilityLiveRegion="polite" style={{ flex: 1, textAlign: 'center', color: colors.mutedForeground, fontSize: 11, fontWeight: '600' }}>
      Page {pageInfo.currentPage} of {pageInfo.lastPage}{totalText}
    </Text>
    <Pressable
      testID={`${testID}-next`}
      accessibilityRole="button"
      accessibilityLabel="Next page"
      accessibilityState={{ disabled: !pageInfo.hasNext || loading }}
      disabled={!pageInfo.hasNext || loading}
      onPress={() => onPageChange(pageInfo.currentPage + 1)}
      style={{ minWidth: 40, minHeight: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary, opacity: !pageInfo.hasNext || loading ? 0.45 : 1 }}
    >
      <Feather name="chevron-right" size={18} color={colors.foreground} />
    </Pressable>
  </View>;
}
