import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { LocalizedText as Text } from '@/components/LocalizedText';
import { Card, EmptyState, ErrorState, LoadingCard, Screen } from '@/components/InvestorUI';
import { BuyerProductPrice } from '@/components/BuyerProductPrice';
import { BuyerProductImage } from '@/components/BuyerProductImage';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useAppPreferences } from '@/context/AppPreferencesContext';
import {
  getGetBuyerCartQueryKey,
  getGetProductsQueryKey,
  useAddBuyerCartItem,
  useGetProducts,
} from '@workspace/api-client-react';
import { amount, first, messageOf, record } from '@/lib/data';
import { categoryName, productMinimumQuantity, rowsFromResponse } from '@/lib/buyer-data';
import { buyerProductGalleryImages, buyerProductHasPdfReport, buyerProductReportDownloadPath, buyerProductSpecs, buyerProductValues } from '@/lib/buyer-product-data';
import { downloadAndSharePublicPdf } from '@/lib/file-download';
import { motionHaptic } from '@/lib/motion';
import { useBuyerGuestFlow } from '@/context/BuyerGuestFlowContext';
import { goBackOrReplace } from '@/lib/safe-navigation';
import { translateUi } from '@/lib/strings';

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <Card style={{ marginTop: 12, padding: 16, borderRadius: 20 }}>
      <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800', marginBottom: 10 }}>{title}</Text>
      {children}
    </Card>
  );
}

function DetailRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  const colors = useColors();
  return (
    <View style={{
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 14,
      paddingVertical: 10,
      borderBottomWidth: last ? 0 : 1,
      borderBottomColor: colors.border,
    }}>
      <Text style={{ flex: 1, color: colors.mutedForeground, fontSize: 12, lineHeight: 17 }}>{label}</Text>
      <Text style={{ flex: 1.2, color: colors.foreground, fontSize: 12, lineHeight: 17, fontWeight: '600', textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

function ValueSection({ title, values }: { title: string; values: string[] }) {
  const colors = useColors();
  if (!values.length) return null;
  return (
    <DetailSection title={title}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {values.map((value, index) => (
          <View key={`${value}-${index}`} style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.secondary,
            paddingHorizontal: 10,
            paddingVertical: 7,
          }}>
            <Text style={{ color: colors.foreground, fontSize: 10, lineHeight: 14, fontWeight: '600' }}>{value}</Text>
          </View>
        ))}
      </View>
    </DetailSection>
  );
}

export default function BuyerProductDetails() {
  const colors = useColors();
  const { isRTL, preferences } = useAppPreferences();
  const t = (value: string) => translateUi(value, preferences.language);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { ready, token, apiOrigin, user } = useAuth();
  const guestFlow = useBuyerGuestFlow();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const numericId = Number(rawId);
  const validId = !!rawId && /^\d+$/.test(rawId) && Number.isSafeInteger(numericId) && numericId > 0;
  const catalogEnabled = ready && !!apiOrigin && validId;
  const productsQuery = useGetProducts({ per_page: 100 }, {
    query: {
      queryKey: getGetProductsQueryKey({ per_page: 100 }),
      enabled: catalogEnabled,
      retry: false,
      staleTime: 60_000,
    },
  });
  const products = rowsFromResponse(productsQuery.data);
  const product = useMemo(
    () => validId ? products.find(item => amount(item, ['id']) === numericId) ?? null : null,
    [numericId, products, validId],
  );
  const galleryRef = useRef<ScrollViewInstance | null>(null);
  const fullscreenGalleryRef = useRef<ScrollViewInstance | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [fullscreenGalleryOpen, setFullscreenGalleryOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const [actionError, setActionError] = useState('');
  const [reportError, setReportError] = useState('');
  const [reportDownloading, setReportDownloading] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const productId = product ? String(amount(product, ['id']) ?? numericId) : String(numericId);
  const favoritesKey = `buyer-product-favourites:${first(record(user), ['id'], 'guest')}`;
  const galleryImages = useMemo(
    () => product ? buyerProductGalleryImages(product, apiOrigin) : [],
    [apiOrigin, product],
  );
  const addToCart = useAddBuyerCartItem();
  const name = product ? first(product, ['name'], 'Export product') : 'Product details';
  const galleryWidth = Math.max(1, windowWidth);
  const galleryHeight = Math.round(Math.min(430, Math.max(320, windowHeight * 0.42)));
  const reportDownloadPath = product ? buyerProductReportDownloadPath(product) : '';
  const hasPdfReport = !!product && buyerProductHasPdfReport(product);
  const productApproved = !!product && first(product, ['status']).toLowerCase() === 'approved';
  const summary = product
    ? first(product, ['short_description', 'shortDescription', 'description'])
    : '';
  const fullDescription = product
    ? first(product, ['description'], summary)
    : '';
  const specs = product ? buyerProductSpecs(product) : [];
  const certifications = product ? buyerProductValues(product, 'certifications') : [];
  const labTested = hasPdfReport || certifications.some(value => /lab|sgs|coa|test/i.test(value));
  const paymentTerms = product ? buyerProductValues(product, 'payment_terms') : [];
  const deliveryTerms = product ? buyerProductValues(product, 'delivery_terms') : [];
  const packaging = product ? buyerProductValues(product, 'packaging_options') : [];
  const exportMarkets = product ? buyerProductValues(product, 'export_markets') : [];
  const additionalDetails = product
    ? ([
      ['HS code', first(product, ['hs_code'])],
      ['Shelf life', first(product, ['shelf_life'])],
      ['Storage', first(product, ['storage_instructions'])],
      ['Lead time', first(product, ['lead_time'])],
    ] as [string, string][]).filter(([, value]) => value)
    : [];
  const favorite = favoriteIds.includes(productId);

  useEffect(() => {
    let active = true;
    setFavoriteIds([]);
    AsyncStorage.getItem(favoritesKey).then(value => {
      if (!active || !value) return;
      try {
        const saved: unknown = JSON.parse(value);
        if (Array.isArray(saved)) setFavoriteIds(saved.filter((id): id is string => typeof id === 'string'));
      } catch {
        setFavoriteIds([]);
      }
    }).catch(() => setFavoriteIds([]));
    return () => { active = false; };
  }, [favoritesKey]);

  useEffect(() => {
    setActiveImageIndex(0);
    setFullscreenGalleryOpen(false);
    setAdded(false);
    setActionError('');
    setReportError('');
  }, [productId]);

  async function handleAddToCart() {
    if (!product) return;
    const id = amount(product, ['id']);
    if (!id) {
      setActionError('This product is missing its catalogue ID, so it cannot be added to your cart.');
      return;
    }
    setActionError('');
    if (!token) {
      try {
        await guestFlow.addGuestProduct(product);
        setAdded(true);
        motionHaptic('action');
      } catch (error) {
        motionHaptic('error');
        setActionError(messageOf(error));
      }
      return;
    }
    try {
      await addToCart.mutateAsync({ data: { product_id: id, qty: productMinimumQuantity(product) } });
      await queryClient.invalidateQueries({ queryKey: getGetBuyerCartQueryKey() });
      setAdded(true);
      motionHaptic('action');
    } catch (error) {
      motionHaptic('error');
      setActionError(messageOf(error));
    }
  }

  async function handleToggleFavorite() {
    if (!product) return;
    if (!token) {
      router.push({ pathname: '/(auth)/login', params: { returnTo: '/(buyer-tabs)/buyer-products' } });
      return;
    }
    const next = favorite
      ? favoriteIds.filter(id => id !== productId)
      : [...favoriteIds, productId];
    setFavoriteIds(next);
    try {
      await AsyncStorage.setItem(favoritesKey, JSON.stringify(next));
      setActionError('');
    } catch {
      setActionError('This product could not be saved to your device favourites.');
    }
  }

  async function handleDownloadReport() {
    if (!product || !reportDownloadPath) return;
    setReportError('');
    setReportDownloading(true);
    try {
      await downloadAndSharePublicPdf(reportDownloadPath, `${name}-lab-report`, apiOrigin);
    } catch (error) {
      setReportError(messageOf(error));
    } finally {
      setReportDownloading(false);
    }
  }

  return (
    <Screen
      title=""
      hideHeader
      refreshable
      edgeToEdgeTop
      overlay={(
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <Pressable
            testID="buyer-product-header-back"
            accessibilityRole="button"
            accessibilityLabel={t('Back')}
            hitSlop={8}
            onPress={() => goBackOrReplace('/(buyer-tabs)/buyer-products')}
            style={({ pressed }) => ({
              position: 'absolute',
              top: insets.top + 8,
              left: 16,
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 16,
              backgroundColor: colors.glassFill,
              borderWidth: 1,
              borderColor: colors.glassBorder,
              opacity: pressed ? 0.78 : 1,
            })}
          >
            <Feather name={isRTL ? 'arrow-right' : 'arrow-left'} size={20} color={colors.primary} />
          </Pressable>
        </View>
      )}
    >
      {!ready ? <LoadingCard label="Connecting to the OG Exports catalogue…" lines={2} /> : null}
      {ready && !apiOrigin ? <ErrorState message="The product catalogue is not connected. Please try again later." /> : null}
      {ready && !!apiOrigin && productsQuery.isLoading ? <LoadingCard label="Loading product details…" lines={3} /> : null}
      {productsQuery.isError ? (
        <ErrorState message="Product details could not be loaded." error={productsQuery.error} onRetry={() => void productsQuery.refetch()} />
      ) : null}
      {ready && !!apiOrigin && !productsQuery.isLoading && !productsQuery.isError && !product ? (
        <EmptyState
          title={validId ? 'Product is no longer available' : 'Product not found'}
          body="This item may have been removed from the approved catalogue. Return to Products to choose another export."
          icon="package"
        />
      ) : null}

      {product ? (
        <>
          <View
            testID="buyer-product-gallery"
            style={{
              height: galleryHeight,
              width: galleryWidth,
              marginHorizontal: -20,
              overflow: 'hidden',
              borderBottomLeftRadius: 28,
              borderBottomRightRadius: 28,
              backgroundColor: colors.secondary,
            }}
          >
            {galleryImages.length ? (
              <ScrollView
                ref={galleryRef}
                horizontal
                pagingEnabled
                bounces={false}
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={event => {
                  const index = Math.round(event.nativeEvent.contentOffset.x / galleryWidth);
                  setActiveImageIndex(Math.max(0, Math.min(index, galleryImages.length - 1)));
                }}
              >
                {galleryImages.map((uri, index) => (
                  <Pressable
                    key={`${uri}-${index}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${name} product photo ${index + 1} of ${galleryImages.length}`}
                    onPress={() => setFullscreenGalleryOpen(true)}
                    style={{ width: galleryWidth, height: galleryHeight }}
                  >
                    <BuyerProductImage
                      testID={`buyer-product-gallery-image-${index + 1}`}
                      uri={uri}
                      label={`${name} product photo ${index + 1} of ${galleryImages.length}`}
                      fallbackLabel="OG Exports product"
                      priority={index === activeImageIndex ? 'high' : 'low'}
                      style={{ width: galleryWidth, height: galleryHeight }}
                    />
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lightGreen }}>
                <Feather name="package" size={42} color={colors.primary} />
                <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 8 }}>OG Exports product</Text>
              </View>
            )}
            <View
              testID="buyer-product-trust-badges"
              style={{
                position: 'absolute',
                top: insets.top + 60,
                left: 14,
                right: 64,
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 7,
              }}
            >
              <View style={{
                maxWidth: '65%',
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.glassBorder,
                backgroundColor: colors.glassFill,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}>
                <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 10, fontWeight: '800' }}>{categoryName(product)}</Text>
              </View>
              {first(product, ['status']).toLowerCase() === 'approved' ? (
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: colors.glassBorder,
                  backgroundColor: colors.statusSuccessBackground,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                }}>
                  <Feather name="check-circle" size={11} color={colors.statusSuccess} />
                  <Text style={{ color: colors.statusSuccess, fontSize: 10, fontWeight: '800' }}>OG approved</Text>
                </View>
              ) : null}
            </View>
            <Pressable
              testID="buyer-product-gallery-fullscreen"
              accessibilityRole="button"
              accessibilityLabel="View product photos full screen"
              onPress={() => setFullscreenGalleryOpen(true)}
              style={({ pressed }) => ({
                position: 'absolute',
                bottom: 12,
                left: 12,
                width: 42,
                height: 42,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 15,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.glassBorder,
                opacity: pressed ? 0.78 : 1,
              })}
            >
              <Feather name="maximize" size={17} color={colors.foreground} />
            </Pressable>
            <Pressable
              testID={`buyer-product-detail-favorite-${productId}`}
              accessibilityRole="button"
              accessibilityLabel={favorite ? `Remove ${name} from saved products` : `Save ${name}`}
              accessibilityState={{ selected: favorite }}
              onPress={() => void handleToggleFavorite()}
              style={({ pressed }) => ({
                position: 'absolute',
                top: insets.top + 8,
                right: 12,
                width: 42,
                height: 42,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 21,
                backgroundColor: colors.glassFill,
                borderWidth: 1,
                borderColor: colors.glassBorder,
                opacity: pressed ? 0.78 : 1,
              })}
            >
              <Feather name="heart" size={18} color={favorite ? colors.accent : colors.foreground} />
            </Pressable>
            {galleryImages.length > 1 ? (
              <View style={{ position: 'absolute', right: 12, bottom: 12, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.card }}>
                <Text style={{ color: colors.foreground, fontSize: 10, fontWeight: '800' }}>
                  {String(activeImageIndex + 1).padStart(2, '0')} / {String(galleryImages.length).padStart(2, '0')}
                </Text>
              </View>
            ) : null}
          </View>
          {galleryImages.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 10, paddingBottom: 2 }}>
              {galleryImages.map((uri, index) => (
                <Pressable
                  key={`${uri}-thumbnail-${index}`}
                  testID={`buyer-product-gallery-thumbnail-${index + 1}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Show product photo ${index + 1} of ${galleryImages.length}`}
                  accessibilityState={{ selected: activeImageIndex === index }}
                  onPress={() => {
                    setActiveImageIndex(index);
                    galleryRef.current?.scrollTo({ x: index * galleryWidth, y: 0, animated: true });
                  }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 13,
                    overflow: 'hidden',
                    borderWidth: activeImageIndex === index ? 2 : 1,
                    borderColor: activeImageIndex === index ? colors.accent : colors.border,
                    backgroundColor: colors.lightGreen,
                  }}
                >
                  <BuyerProductImage
                    uri={uri}
                    label={`${name} photo thumbnail ${index + 1}`}
                    priority="low"
                    style={{ width: '100%', height: '100%' }}
                  />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          <Modal
            visible={fullscreenGalleryOpen && galleryImages.length > 0}
            transparent={false}
            animationType="fade"
            presentationStyle="fullScreen"
            statusBarTranslucent
            onShow={() => fullscreenGalleryRef.current?.scrollTo({
              x: activeImageIndex * galleryWidth,
              y: 0,
              animated: false,
            })}
            onRequestClose={() => setFullscreenGalleryOpen(false)}
          >
            <View testID="buyer-product-gallery-viewer" style={{ flex: 1, backgroundColor: colors.background }}>
              <StatusBar hidden />
              <ScrollView
                ref={fullscreenGalleryRef}
                horizontal
                pagingEnabled
                bounces={false}
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={event => {
                  const index = Math.round(event.nativeEvent.contentOffset.x / galleryWidth);
                  const nextIndex = Math.max(0, Math.min(index, galleryImages.length - 1));
                  setActiveImageIndex(nextIndex);
                  galleryRef.current?.scrollTo({ x: nextIndex * galleryWidth, y: 0, animated: false });
                }}
              >
                {galleryImages.map((uri, index) => (
                  <View key={`${uri}-full-${index}`} style={{ width: galleryWidth, height: windowHeight, alignItems: 'center', justifyContent: 'center' }}>
                    <BuyerProductImage
                      uri={uri}
                      label={`${name} product photo ${index + 1} of ${galleryImages.length}`}
                      priority={index === activeImageIndex ? 'high' : 'low'}
                      contentFit="contain"
                      backgroundColor={colors.background}
                      style={{ width: galleryWidth, height: windowHeight }}
                    />
                  </View>
                ))}
              </ScrollView>
              <Pressable
                testID="buyer-product-gallery-close"
                accessibilityRole="button"
                accessibilityLabel="Close product photos"
                onPress={() => setFullscreenGalleryOpen(false)}
                hitSlop={8}
                style={({ pressed }) => ({
                  position: 'absolute',
                  top: insets.top + 14,
                  right: 18,
                  width: 44,
                  height: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 16,
                  backgroundColor: 'rgba(10, 18, 20, 0.76)',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.22)',
                  opacity: pressed ? 0.78 : 1,
                })}
              >
                <Feather name="x" size={22} color="#FFFFFF" />
              </Pressable>
              <View
                testID="buyer-product-gallery-page-count"
                style={{
                  position: 'absolute',
                  bottom: insets.bottom + 26,
                  alignSelf: 'center',
                  paddingHorizontal: 13,
                  paddingVertical: 7,
                  borderRadius: 18,
                  backgroundColor: 'rgba(10, 18, 20, 0.76)',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.22)',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                  {String(activeImageIndex + 1).padStart(2, '0')} / {String(galleryImages.length).padStart(2, '0')}
                </Text>
              </View>
            </View>
          </Modal>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 4 }}>
            <Pressable
              testID="buyer-product-download-lab-report"
              accessibilityRole="button"
              accessibilityState={{ disabled: !hasPdfReport || reportDownloading, busy: reportDownloading }}
              accessibilityLabel={hasPdfReport ? `Download or share ${name} PDF report` : 'Product PDF report is not available'}
              disabled={!hasPdfReport || reportDownloading}
              onPress={() => void handleDownloadReport()}
              style={({ pressed }) => ({
                flex: 1.15,
                minHeight: 68,
                borderRadius: 15,
                borderWidth: 1,
                borderColor: hasPdfReport ? colors.accent : colors.border,
                backgroundColor: hasPdfReport ? colors.glassTintGold : colors.secondary,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                opacity: !hasPdfReport ? 0.72 : pressed ? 0.82 : 1,
              })}
            >
              {reportDownloading
                ? <ActivityIndicator size="small" color={colors.primary} />
                : <Feather name="download" size={18} color={hasPdfReport ? colors.primary : colors.mutedForeground} />}
              <Text numberOfLines={1} style={{ color: colors.primary, fontSize: 8, fontWeight: '800', letterSpacing: 0.3 }}>
                {reportDownloading ? 'PREPARING PDF' : hasPdfReport ? 'DOWNLOAD REPORT' : 'REPORT NOT ADDED'}
              </Text>
            </Pressable>
            <View style={{ flex: 1, minHeight: 68, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.secondary, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 }}>
              <Feather name={productApproved ? 'award' : 'shield'} size={18} color={productApproved ? colors.primary : colors.mutedForeground} />
              <Text numberOfLines={1} style={{ color: productApproved ? colors.primary : colors.mutedForeground, fontSize: 8, fontWeight: '800', letterSpacing: 0.3 }}>
                {productApproved ? 'QUALITY ASSURED' : 'QUALITY REVIEW PENDING'}
              </Text>
            </View>
            <View style={{ flex: 1, minHeight: 68, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.secondary, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 }}>
              <Feather name={labTested ? 'check-circle' : 'file-text'} size={18} color={labTested ? colors.primary : colors.mutedForeground} />
              <Text numberOfLines={1} style={{ color: labTested ? colors.primary : colors.mutedForeground, fontSize: 8, fontWeight: '800', letterSpacing: 0.3 }}>
                {labTested ? 'LAB TESTED' : 'LAB REPORT PENDING'}
              </Text>
            </View>
          </View>
          {reportError ? (
            <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 12, lineHeight: 18, marginTop: 5 }}>
              {reportError}
            </Text>
          ) : null}

          <View style={{ marginTop: 17 }}>
            <Text style={{ color: colors.accentText, fontSize: 10, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' }}>
              OG Exports · Product catalogue
            </Text>
            <Text style={{ color: colors.foreground, fontSize: 25, lineHeight: 31, fontWeight: '800', marginTop: 6 }}>{name}</Text>
            {first(product, ['origin']) ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 }}>
                <Feather name="map-pin" size={13} color={colors.mutedForeground} />
                <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>Origin: {first(product, ['origin'])}</Text>
              </View>
            ) : null}
            {first(product, ['sku']) ? (
              <Text style={{ color: colors.mutedForeground, fontSize: 10, marginTop: 5 }}>Product code: {first(product, ['sku'])}</Text>
            ) : null}
            {summary ? (
              <Text numberOfLines={4} style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 20, marginTop: 12 }}>{summary}</Text>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            <Card style={{ flex: 1, marginBottom: 0, padding: 14, borderRadius: 18, backgroundColor: colors.glassTintGold }}>
              <Text style={{ color: colors.mutedForeground, fontSize: 9, fontWeight: '800', letterSpacing: 0.8 }}>PRODUCT PRICE</Text>
              <View style={{ marginTop: 5 }}>
                <BuyerProductPrice product={product} />
              </View>
            </Card>
            <Card style={{ flex: 1, marginBottom: 0, padding: 14, borderRadius: 18 }}>
              <Text style={{ color: colors.mutedForeground, fontSize: 9, fontWeight: '800', letterSpacing: 0.8 }}>MINIMUM ORDER</Text>
              <Text style={{ color: colors.foreground, fontSize: 13, lineHeight: 19, fontWeight: '700', marginTop: 5 }}>
                {first(product, ['moq', 'min_order'], 'Confirm with our trade desk')}
              </Text>
            </Card>
          </View>

          <View style={{ flexDirection: 'row', gap: 9, marginTop: 14 }}>
            <Pressable
              testID={`buyer-product-detail-add-${productId}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: addToCart.isPending || added, busy: addToCart.isPending }}
              disabled={addToCart.isPending || added}
              onPress={() => void handleAddToCart()}
              style={({ pressed }) => ({
                minHeight: 50,
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                borderRadius: 15,
                backgroundColor: added ? colors.statusSuccess : colors.buttonBackground,
                opacity: addToCart.isPending ? 0.72 : pressed ? 0.86 : 1,
              })}
            >
              {addToCart.isPending
                ? <ActivityIndicator size="small" color={colors.buttonForeground} />
                : <Feather name={added ? 'check' : 'shopping-cart'} size={16} color={colors.buttonForeground} />}
              <Text style={{ color: colors.buttonForeground, fontSize: 12, fontWeight: '800' }}>
                {addToCart.isPending ? 'Adding…' : added ? 'Added to cart' : token ? 'Add to cart' : 'Sign in to add'}
              </Text>
            </Pressable>
            {added ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/buyer-cart')}
                style={({ pressed }) => ({
                  minHeight: 50,
                  paddingHorizontal: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 15,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Text style={{ color: colors.foreground, fontSize: 11, fontWeight: '700' }}>View cart</Text>
              </Pressable>
            ) : null}
          </View>
          {actionError ? (
            <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 12, lineHeight: 18, marginTop: 10 }}>
              {actionError}
            </Text>
          ) : null}

          {fullDescription && fullDescription !== summary ? (
            <DetailSection title="Product overview">
              <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 19 }}>{fullDescription}</Text>
            </DetailSection>
          ) : null}

          {specs.length ? (
            <DetailSection title="Complete specifications">
              {specs.map((spec, index) => (
                <DetailRow key={`${spec.label}-${index}`} label={spec.label} value={spec.value} last={index === specs.length - 1} />
              ))}
            </DetailSection>
          ) : null}

          <ValueSection title="Certifications" values={certifications} />
          <ValueSection title="Payment terms" values={paymentTerms} />
          <ValueSection title="Delivery terms" values={deliveryTerms} />
          <ValueSection title="Packaging options" values={packaging} />
          <ValueSection title="Active export markets" values={exportMarkets} />

          {additionalDetails.length ? (
            <DetailSection title="Additional product information">
              {additionalDetails.map(([label, value], index) => (
                <DetailRow key={label} label={label} value={value} last={index === additionalDetails.length - 1} />
              ))}
            </DetailSection>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
