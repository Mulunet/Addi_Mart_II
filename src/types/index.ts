export type Language = 'en' | 'ti';

export type ChannelType = 'web' | 'android_pwa' | 'telegram' | 'whatsapp';

export type CategoryId =
  | 'all'
  | 'saved'
  | 'grains'
  | 'oil_spices'
  | 'dairy_bakery'
  | 'produce'
  | 'beverages'
  | 'household';

export type SortOption = 'featured' | 'price_asc' | 'price_desc' | 'savings';

export type DeliverySlotId = 'express' | 'afternoon' | 'evening' | 'morning';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export type UnitType = 'kg' | 'liter' | 'g' | 'ml' | 'piece' | 'pack';

export type SubstitutionPref = 'best_match' | 'call_first' | 'remove';

export type PaymentMethod = 'cod' | 'telebirr' | 'cbe_birr' | 'mpesa';

export type OrderStage = 0 | 1 | 2 | 3;

export interface ProductVariant {
  id: string;
  unit: UnitType;
  unitAmount: string;
  priceEtb: number;
  compareAtEtb?: number;
  stockStatus: StockStatus;
  stockCount: number;
}

export interface Product {
  id: string;
  nameEn: string;
  nameTi: string;
  descriptionEn: string;
  descriptionTi: string;
  originEn?: string;
  originTi?: string;
  category: Exclude<CategoryId, 'all' | 'saved'>;
  unit: UnitType;
  unitAmount: string;
  priceEtb: number;
  compareAtEtb?: number;
  stockStatus: StockStatus;
  stockCount: number;
  variants?: ProductVariant[];
  aliases: string[];
  image?: string;
  svgKind: 'teff' | 'flour' | 'rice' | 'pasta' | 'lentils' | 'oil' | 'berbere' | 'sugar' | 'salt' | 'milk' | 'eggs' | 'bread' | 'tomato' | 'onion' | 'coffee' | 'water' | 'juice' | 'soap' | 'detergent' | 'tissue';
  alternativeIds?: string[];
  nutritionEn?: string;
  nutritionTi?: string;
  isTrending?: boolean;
}

export interface GroceryBundle {
  id: string;
  titleEn: string;
  titleTi: string;
  subtitleEn: string;
  subtitleTi: string;
  productIds: string[];
}

export interface SubCityZone {
  id: string;
  nameEn: string;
  nameTi: string;
  feeEtb: number;
  freeThresholdEtb: number;
  etaMinutes: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface OrderItemSnapshot {
  sku: string;
  productId: string;
  variantId?: string;
  nameEn: string;
  nameTi: string;
  unitLabelEn: string;
  unitLabelTi: string;
  qty: number;
  priceEtb: number;
  lineTotalEtb: number;
}

export interface GpsCoordinates {
  lat: number;
  lng: number;
}

export interface GpsLocation extends GpsCoordinates {
  mapsUrl: string;
}

/** Exact Google Apps Script backend POST payload contract */
export interface GasOrderPostBody {
  idempotencyKey: string;
  orderId: string;
  channel: ChannelType;
  customerName: string;
  phone: string;
  subCity: string;
  landmark: string;
  deliverySlot: DeliverySlotId;
  riderNote: string;
  gps: GpsCoordinates | null;
  items: Array<{
    sku: string;
    nameEn: string;
    qty: number;
    priceEtb: number;
  }>;
  substitutionPref: SubstitutionPref;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  promoCode: string | null;
  discountEtb: number;
  totalEtb: number;
  deliveryPin: string;
  telegramUserId: number | null;
}

export interface OrderPayload {
  idempotencyKey: string;
  orderId: string;
  channel: ChannelType;
  customerName: string;
  telegramUsername?: string;
  telegramUserId: number | null;
  phone: string;
  subCity: {
    id: string;
    nameEn: string;
    nameTi: string;
    feeEtb: number;
  };
  deliverySlot: DeliverySlotId;
  riderNote: string;
  gps: GpsLocation | null;
  landmark: string;
  substitutionPref: SubstitutionPref;
  items: OrderItemSnapshot[];
  paymentMethod: PaymentMethod;
  paymentRef: string;
  promoCode: string | null;
  discountEtb: number;
  repeatPerkApplied: boolean;
  deliveryPin: string;
  subtotalEtb: number;
  deliveryFeeEtb: number;
  totalEtb: number;
  createdAt: string;
}

export interface OrderRecord extends OrderPayload {
  stage: OrderStage;
  syncedToWebhook: boolean;
  statusToken?: string;
}

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}
