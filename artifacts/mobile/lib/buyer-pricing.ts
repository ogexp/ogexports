type Json = Record<string, unknown>;

export type BuyerPriceDetails = {
  basePrice: number | null;
  salePrice: number | null;
  discountPercentage: number;
  discountAmountPerUnit: number;
  currency: string;
  unitOfMeasure: string;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function numeric(row: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  }
  return null;
}

function text(row: Record<string, unknown>, keys: string[], fallback: string): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return fallback;
}

function normalizedUnit(value: string): string {
  const clean = value.trim().replace(/\s+/g, ' ');
  const key = clean.toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ');

  if (/^(?:m2|m\^2|m²|sqm|sq m|square meters?|square metres?)$/.test(key)) return 'm²';
  if (/^(?:ft2|ft\^2|ft²|sq ft|square feet|square foot)$/.test(key)) return 'ft²';
  if (/^(?:kg|kgs|kilogram|kilograms)$/.test(key)) return 'KG';
  if (/^(?:mt|metric ton|metric tons|metric tonne|metric tonnes)$/.test(key)) return 'MT';
  if (/^(?:l|ltr|liter|litre|liters|litres)$/.test(key)) return 'L';
  if (/^(?:pc|pcs|piece|pieces|each|unit|units)$/.test(key)) return 'Piece';
  if (/^box(?:es)?$/.test(key)) return 'Box';
  if (/^cartons?$/.test(key)) return 'Carton';
  if (/^pallets?$/.test(key)) return 'Pallet';
  if (/^containers?$/.test(key)) return 'Container';

  return clean.replace(/\bkg\b/gi, 'KG').replace(/\bmt\b/gi, 'MT');
}

export function buyerProductUnitOfMeasure(product: Json): string {
  const row = record(product);
  const nestedProduct = record(row.product);
  const details = Object.keys(nestedProduct).length ? { ...nestedProduct, ...row } : row;
  const categoryValue = details.category;
  const category = typeof categoryValue === 'string'
    ? categoryValue
    : text(record(categoryValue), ['name', 'title'], '');
  const categoryDetails = text(details, ['category_name', 'subcategory', 'sub_category'], '');
  const description = [
    text(details, ['name', 'product_name', 'productName'], ''),
    category,
    categoryDetails,
  ].join(' ').toLowerCase();

  // Reed mats (Kizraan) are measured by covered area, not shipment weight.
  if (/\breed\s*mat(?:s|ting)?\b|\bkizraan\b|\bkizran\b|\bwoven\s*mat(?:s|ting)?\b/.test(description)) {
    return 'm²';
  }

  const suppliedUnit = text(details, [
    'unit_of_measure',
    'unitOfMeasure',
    'price_unit',
    'priceUnit',
    'quantity_unit',
    'measurement_unit',
  ], '');
  if (suppliedUnit) return normalizedUnit(suppliedUnit);

  if (/\b(fresh produce|fresh fruits?|fresh vegetables?|fresh herbs?|fresh spices?|spices?|herbs?|condiments?|processed foods?|agricultural inputs?|fertilizers?)\b/.test(description)) {
    return 'KG';
  }
  return 'MT';
}

export function buyerPriceDetails(product: Json): BuyerPriceDetails {
  const row = record(product);
  const nestedProduct = record(row.product);
  const details = Object.keys(nestedProduct).length ? { ...nestedProduct, ...row } : row;
  const basePrice = numeric(details, ['list_unit_price', 'original_unit_price', 'fob', 'price']);
  const rawPercentage = numeric(details, ['discount_percentage', 'discountPercent']) ?? 0;
  const discountPercentage = Math.max(0, Math.min(99.99, rawPercentage));
  const suppliedSalePrice = numeric(details, ['unit_price', 'discounted_unit_price', 'discounted_price']);
  const salePrice = suppliedSalePrice ?? (basePrice === null
    ? null
    : Math.round(basePrice * (1 - discountPercentage / 100) * 100) / 100);
  const suppliedDiscount = numeric(details, ['discount_amount_per_unit', 'discount_amount']);
  const discountAmountPerUnit = suppliedDiscount ?? (
    basePrice !== null && salePrice !== null
      ? Math.round(Math.max(0, basePrice - salePrice) * 100) / 100
      : 0
  );

  return {
    basePrice,
    salePrice,
    discountPercentage,
    discountAmountPerUnit,
    currency: text(details, ['currency'], 'USD').toUpperCase(),
    unitOfMeasure: buyerProductUnitOfMeasure(details),
  };
}
