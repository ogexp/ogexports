import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  buyerCartPaymentTerms,
  buyerProductGalleryImages,
  buyerProductHasPdfReport,
  buyerProductMinimumOrderLabel,
  buyerProductReportDownloadPath,
  buyerProductSpecs,
  buyerProductValues,
  resolveBuyerProductImageUrl,
} from './buyer-product-data.ts';
import { formatFobPrice } from './format-fob-price.ts';
import { buyerPriceDetails, buyerProductUnitOfMeasure } from './buyer-pricing.ts';

test('catalogue product prices display their FOB basis and quote-only products stay unpriced', () => {
  assert.equal(formatFobPrice(1680, 'PKR'), 'FOB · PKR 1,680');
  assert.equal(formatFobPrice(1680, 'invalid'), 'FOB · USD 1,680');
  assert.equal(formatFobPrice(1680, 'USD', 'kg'), 'FOB · USD 1,680 / kg');
  assert.deepEqual(buyerPriceDetails({
    fob: 100,
    discount_percentage: 15,
    unit_of_measure: 'kg',
  }), {
    basePrice: 100,
    salePrice: 85,
    discountPercentage: 15,
    discountAmountPerUnit: 15,
    currency: 'USD',
    unitOfMeasure: 'KG',
  });
  assert.equal(buyerProductUnitOfMeasure({
    name: 'Reed Mats (Kizraan)',
    category: 'Natural & Woven Products',
    unit_of_measure: 'MT',
  }), 'm²');
  assert.equal(buyerPriceDetails({
    name: 'Reed Mats (Kizraan)',
    fob: 6,
    unit_of_measure: 'MT',
  }).unitOfMeasure, 'm²');
  const reedMatPrice = buyerPriceDetails({
    name: 'Reed Mats (Kizraan)',
    fob: 6,
    unit_of_measure: 'MT',
  });
  assert.equal(formatFobPrice(reedMatPrice.salePrice, reedMatPrice.currency, reedMatPrice.unitOfMeasure), 'FOB · USD 6 / m²');
  assert.equal(buyerPriceDetails({
    name: 'Ground Turmeric',
    category: { name: 'Spices, Herbs & Condiments' },
    fob: 12,
  }).unitOfMeasure, 'KG');
  assert.equal(buyerPriceDetails({
    name: 'Yellow Maize',
    category: 'Grains & Cereals',
    fob: 290,
  }).unitOfMeasure, 'MT');
  assert.equal(buyerPriceDetails({ price_unit: 'Square meter' }).unitOfMeasure, 'm²');
  assert.equal(buyerPriceDetails({ price_unit: '40 KG Bag' }).unitOfMeasure, '40 KG Bag');
  assert.deepEqual(buyerPriceDetails({
    fob: 100,
    list_unit_price: 100,
    unit_price: 85,
    discount_percentage: 15,
    discount_amount_per_unit: 15,
  }).salePrice, 85);
  const buyerData = readFileSync(new URL('./buyer-data.ts', import.meta.url), 'utf8');
  assert.match(buyerData, /formatFobPrice\(pricing\.salePrice, pricing\.currency, pricing\.unitOfMeasure\)/);
  assert.match(buyerData, /return 'Request a quote'/);
});

test('buyer product price surfaces consistently show the FOB basis', () => {
  const homeCatalog = readFileSync(new URL('../components/BuyerHomeCatalog.tsx', import.meta.url), 'utf8');
  const productCard = readFileSync(new URL('../components/BuyerProductCard.tsx', import.meta.url), 'utf8');
  const priceComponent = readFileSync(new URL('../components/BuyerProductPrice.tsx', import.meta.url), 'utf8');
  const productDetails = readFileSync(new URL('../app/buyer-product/[id].tsx', import.meta.url), 'utf8');
  const cart = readFileSync(new URL('../components/BuyerCheckoutFlow.tsx', import.meta.url), 'utf8');
  const cartEditor = readFileSync(new URL('../components/BuyerCheckoutCartEditor.tsx', import.meta.url), 'utf8');
  const checkout = readFileSync(new URL('../components/BuyerCheckoutFlow.tsx', import.meta.url), 'utf8');
  const quotation = readFileSync(new URL('../app/buyer-quotation/[id].tsx', import.meta.url), 'utf8');

  assert.match(homeCatalog, /displayPrice\(product\)/);
  assert.match(homeCatalog, /buyerProductMinimumOrderLabel\(product\)/);
  assert.match(productCard, /buyerProductMinimumOrderLabel\(product\)/);
  assert.match(productDetails, /buyerProductMinimumOrderLabel\(product\)/);
  assert.match(productCard, /PRODUCT PRICE/);
  assert.match(productCard, /BuyerProductPrice product=\{product\}/);
  assert.match(productDetails, /BuyerProductPrice product=\{product\}/);
  assert.match(priceComponent, /FadeInDown/);
  assert.match(priceComponent, /% OFF/);
  assert.match(cart, /BuyerProductPrice product=\{item\}/);
  assert.match(cartEditor, /BuyerProductImage/);
  assert.match(checkout, /formatFobPrice\(/);
  assert.match(checkout, /buyerProductUnitOfMeasure\(item\)/);
  assert.match(quotation, /FOB unit price:/);
});

test('container MOQ labels show the container size without the metric-ton estimate', () => {
  assert.equal(
    buyerProductMinimumOrderLabel({ moq: '1 × 20ft Container (~27 MT)' }),
    '1 × 20ft container',
  );
  assert.equal(
    buyerProductMinimumOrderLabel({ min_order: '1*20ft container (~25 MT)' }),
    '1 × 20ft container',
  );
  assert.equal(
    buyerProductMinimumOrderLabel({ moq: '1 × 40ft Container (~27 MT)' }),
    '1 × 40ft container',
  );
  assert.equal(buyerProductMinimumOrderLabel({ moq: '20 MT' }), '20 MT');
});

test('Fresh Produce products show a 40ft reefer MOQ on cards and details', () => {
  assert.equal(
    buyerProductMinimumOrderLabel({
      category: { name: 'Fresh Produce' },
      moq: '1 × 20ft Container (~27 MT)',
    }),
    '1 × 40ft reefer',
  );
  assert.equal(
    buyerProductMinimumOrderLabel({
      category_name: 'Fresh Vegetables',
      min_order: '15 MT',
    }),
    '1 × 40ft reefer',
  );
  assert.equal(
    buyerProductMinimumOrderLabel({
      category: { name: 'Grains & Cereals' },
      moq: '1 × 20ft Container (~27 MT)',
    }),
    '1 × 20ft container',
  );
});

test('buyer homepage product sections use consistent premium spacing', () => {
  const homeCatalog = readFileSync(new URL('../components/BuyerHomeCatalog.tsx', import.meta.url), 'utf8');

  assert.match(homeCatalog, /const productGridCardWidth = Math\.min\(224, \(windowWidth - 54\) \/ 2\);/);
  assert.match(homeCatalog, /mainProductRow:\s*\{\s*flexDirection: 'row',\s*gap: 12,[\s\S]*?paddingBottom: 18,/);
  assert.match(homeCatalog, /productGrid:\s*\{\s*flexDirection: 'row',\s*flexWrap: 'wrap',\s*gap: 14,[\s\S]*?paddingBottom: 10,/);
  assert.match(homeCatalog, /categoryRow:\s*\{\s*flexDirection: 'row',\s*gap: 12,[\s\S]*?paddingBottom: 14,/);
  assert.match(homeCatalog, /categoryImage:\s*\{\s*height: 125,\s*justifyContent: 'flex-end'/);
  assert.match(homeCatalog, /<LinearGradient/);
  assert.match(homeCatalog, /styles\.sectionHeader, \{ marginTop: 8, marginBottom: 12 \}/);
  assert.match(homeCatalog, /styles\.sectionHeader, \{ marginTop: 12, marginBottom: 12 \}/);
  assert.doesNotMatch(homeCatalog, /buyer-home-contact/);
});

test('buyer homepage shows featured main products once and keeps single-item category cards landscape', () => {
  const homeCatalog = readFileSync(new URL('../components/BuyerHomeCatalog.tsx', import.meta.url), 'utf8');

  assert.match(homeCatalog, /buyerHomeMainProducts\(filteredProducts\)/, 'the main row contains all featured products only');
  assert.match(homeCatalog, /buyerHomeCategoryProducts\(products, apiCategories, 2, mainProductKeys\)/, 'featured products are excluded from category lists');
  assert.match(homeCatalog, /buyerHomeCategoryProducts\(products, apiCategories, 1, displayedProductKeys\)/, 'category images use products not already shown elsewhere');
  assert.match(homeCatalog, /buyerHomeCategoryProducts\(products, apiCategories, 1\)/, 'category tiles fall back to a matching product image when needed');
  assert.match(homeCatalog, /categoryImageSections\.find/);
  assert.match(homeCatalog, /categoryImageFallbackSections\.find/);
  assert.match(homeCatalog, /buyerHomeCategoryLabel\(section\.name\)/, 'category headings use the shorter home labels');
  assert.match(homeCatalog, /testID="buyer-home-main-products"/);
  assert.match(homeCatalog, /testID="buyer-home-explore-categories"/);
  assert.match(homeCatalog, /No main products are available right now\./);
  assert.doesNotMatch(homeCatalog, /Products to explore/);
  assert.doesNotMatch(homeCatalog, /filteredProducts\.slice\(0,\s*8\)/, 'the second homepage-wide product grid is removed');
  assert.match(homeCatalog, /section\.products\.length === 1/);
  assert.match(homeCatalog, /const landscapeCardWidth = Math\.max\(0, Math\.min\(620, windowWidth - 40\)\)/);
  assert.match(homeCatalog, /layout=\{landscape \? 'landscape' : 'grid'\}/);
  assert.match(homeCatalog, /styles\.landscapeCard/);
  assert.match(homeCatalog, /Minimum order:/);
  assert.match(homeCatalog, /onSelectCategory\(section\.name\)/, 'category navigation stays connected');
});

test('product specs keep only complete label and value pairs', () => {
  assert.deepEqual(buyerProductSpecs({
    specs: [
      { label: 'Purity', value: '99.5% Min' },
      { label: 'Moisture', value: '6% Max' },
      { label: 'Missing value' },
      { value: 'No label' },
    ],
  }), [
    { label: 'Purity', value: '99.5% Min' },
    { label: 'Moisture', value: '6% Max' },
  ]);
});

test('product list fields support strings and server-provided objects', () => {
  assert.deepEqual(buyerProductValues({
    certifications: [
      'Lab Tested',
      { name: 'Phytosanitary' },
      { title: 'COA' },
      '',
      'Lab Tested',
    ],
  }, 'certifications'), ['Lab Tested', 'Phytosanitary', 'COA']);
});

test('product list fields accept delimited text and safely ignore absent data', () => {
  assert.deepEqual(buyerProductValues({ payment_terms: 'LC at Sight; TT, SBLC' }, 'payment_terms'), [
    'LC at Sight',
    'TT',
    'SBLC',
  ]);
  assert.deepEqual(buyerProductValues({}, 'packaging_options'), []);
});

test('checkout reads separate payment terms directly from each cart product', () => {
  assert.deepEqual(buyerCartPaymentTerms([
    {
      product_id: 12,
      product: { name: 'Basmati Rice', payment_terms: ['LC at Sight', 'TT (30% advance)'] },
    },
    {
      product_id: 18,
      product: { name: 'Sesame Seeds', payment_terms: ['SBLC', 'TT (50% advance)'] },
    },
  ]), [
    {
      key: '12',
      productName: 'Basmati Rice',
      terms: ['LC at Sight', 'TT (30% advance)'],
    },
    {
      key: '18',
      productName: 'Sesame Seeds',
      terms: ['SBLC', 'TT (50% advance)'],
    },
  ]);
});

test('product gallery shows every uploaded image, ordered and without duplicate cover photos', () => {
  const gallery = buyerProductGalleryImages({
    image_url: 'product_images/cover.jpg',
    media: [
      { url: 'product_images/photo-2.jpg', type: 'image', sort_order: 1 },
      { url: 'product_images/photo-1.jpg', type: 'image', sort_order: 0 },
      { url: 'product_images/video.mp4', type: 'video', sort_order: 2 },
      ...Array.from({ length: 12 }, (_, index) => ({
        url: `product_images/extra-${index}.jpg`,
        type: 'image',
        sort_order: index + 3,
      })),
    ],
  }, 'https://api.example.test');

  assert.equal(gallery.length, 15);
  assert.equal(gallery[0], 'https://api.example.test/product_images/cover.jpg');
  assert.equal(gallery[1], 'https://api.example.test/product_images/photo-1.jpg');
  assert.equal(gallery.includes('https://api.example.test/product_images/video.mp4'), false);
});

test('product gallery also reads the admin gallery path format', () => {
  assert.deepEqual(
    buyerProductGalleryImages({
      imagePath: 'product_images/cover.jpg',
      galleryPaths: ['product_images/side.jpg', 'product_images/detail.jpg'],
    }, 'https://api.example.test'),
    [
      'https://api.example.test/product_images/cover.jpg',
      'https://api.example.test/product_images/side.jpg',
      'https://api.example.test/product_images/detail.jpg',
    ],
  );
});

test('product report action uses the public PDF route and only accepts PDF reports', () => {
  assert.equal(
    buyerProductReportDownloadPath({ slug: 'premium-rice' }),
    'api/products/premium-rice/lab-report',
  );
  assert.equal(
    buyerProductReportDownloadPath({ lab_report_url: 'https://cdn.example.test/coa.pdf' }),
    'https://cdn.example.test/coa.pdf',
  );
  assert.equal(buyerProductHasPdfReport({ lab_report_path: 'downloads/reports/coa.PDF' }), true);
  assert.equal(buyerProductHasPdfReport({ lab_report_path: 'downloads/reports/coa.docx' }), false);
});

test('product image paths resolve to the API host for native image loading', () => {
  assert.equal(
    resolveBuyerProductImageUrl('product_images/maize.jpg', 'https://api.example.test/api'),
    'https://api.example.test/product_images/maize.jpg',
  );
  assert.equal(
    resolveBuyerProductImageUrl('uploads/products/rice.jpg', 'https://api.example.test'),
    'https://api.example.test/storage/uploads/products/rice.jpg',
  );
  assert.equal(resolveBuyerProductImageUrl('', 'https://api.example.test'), '');
});

test('all Buyer product photos use URL normalization, lazy requests, and disk caching', () => {
  const imageComponent = readFileSync(new URL('../components/BuyerProductImage.tsx', import.meta.url), 'utf8');
  const productSurfaces = [
    readFileSync(new URL('../components/BuyerProductCard.tsx', import.meta.url), 'utf8'),
    readFileSync(new URL('../components/BuyerHomeCatalog.tsx', import.meta.url), 'utf8'),
    readFileSync(new URL('../components/BuyerCheckoutCartEditor.tsx', import.meta.url), 'utf8'),
    readFileSync(new URL('../app/buyer-product/[id].tsx', import.meta.url), 'utf8'),
  ];

  assert.match(imageComponent, /resolveBuyerProductImageUrl\(uri \?\? '', apiOrigin\)/);
  assert.match(imageComponent, /cachePolicy="memory-disk"/);
  assert.match(imageComponent, /loading="lazy"/);
  assert.match(imageComponent, /recyclingKey=\{imageUrl\}/);
  for (const surface of productSurfaces) {
    assert.match(surface, /BuyerProductImage/);
    assert.doesNotMatch(surface, /<Image\b/, 'product surfaces should share the cached remote-image component');
  }
});

test('product detail photos open by tapping without a full-screen overlay icon', () => {
  const detail = readFileSync(new URL('../app/buyer-product/[id].tsx', import.meta.url), 'utf8');
  const imageComponent = readFileSync(new URL('../components/BuyerProductImage.tsx', import.meta.url), 'utf8');

  assert.match(detail, /galleryWidth = Math\.max\(1, windowWidth\)/);
  assert.match(detail, /marginHorizontal: -20/);
  assert.doesNotMatch(detail, /buyer-product-gallery-fullscreen|name="maximize"/);
  assert.match(detail, /onPress=\{\(\) => setFullscreenGalleryOpen\(true\)\}/);
  assert.match(detail, /presentationStyle="fullScreen"/);
  assert.match(detail, /contentFit="contain"/);
  assert.match(detail, /testID="buyer-product-gallery-close"/);
  assert.match(imageComponent, /contentFit = 'cover'/);
});

test('product photo reaches the top without category or approval badges', () => {
  const detail = readFileSync(new URL('../app/buyer-product/[id].tsx', import.meta.url), 'utf8');
  const rootLayout = readFileSync(new URL('../app/_layout.tsx', import.meta.url), 'utf8');
  const screen = readFileSync(new URL('../components/InvestorUI.tsx', import.meta.url), 'utf8');

  assert.match(detail, /hideHeader\s+refreshable\s+edgeToEdgeTop/);
  assert.match(detail, /overlay=\{\(/);
  assert.match(detail, /testID="buyer-product-header-back"/);
  assert.doesNotMatch(detail, /buyer-product-trust-badges|OG approved|categoryName\(product\)/);
  assert.match(detail, /top: insets\.top \+ 8/);
  assert.match(detail, /goBackOrReplace\('\/\(buyer-tabs\)\/buyer-products'\)/);
  assert.doesNotMatch(detail, /buyer-product-header-title|Product details<\/Text>/);
  assert.match(screen, /edgeToEdgeTop\s*\?\s*0/);
  assert.match(screen, /overlay\?: React\.ReactNode/);
  assert.match(screen, /pointerEvents="box-none" style=\{\[StyleSheet\.absoluteFill, \{ zIndex: 30, elevation: 30 \}\]\}/);
  assert.match(rootLayout, /name="buyer-product\/\[id\]" options=\{\{ headerShown: false \}\}/);
  assert.match(rootLayout, /Platform\.OS === 'android' && !isBuyerProductDetails/);
});
