export const MERCHANT_CONFIG = {
  brandNameEn: 'Addi Mart',
  brandNameTi: 'ዓዲ ማርት',
  cityEn: 'Mekelle, Tigray',
  cityTi: 'መቐለ፣ ትግራይ',
  freeDeliveryThresholdEtb: 1500,
  whatsappNumber:
    import.meta.env.VITE_MERCHANT_WHATSAPP?.trim() || '251914782210',
  telegramBotHandle: '@AddiMartOrderBot',
  gasWebhookUrl: import.meta.env.VITE_GAS_WEBHOOK_URL?.trim() || '',
  payments: {
    telebirr: {
      accountName: 'Addi Mart Retail Mekelle',
      number: '0914782210',
    },
    cbe_birr: {
      accountName: 'Addi Mart Trading PLC',
      accountNumber: '1000419820415',
      shortCode: 'CBE Birr: 0914782210',
    },
    mpesa: {
      accountName: 'Addi Mart Mekelle',
      number: '0704782210',
    },
  },
} as const;
