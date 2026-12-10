import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {App as CapacitorApp} from '@capacitor/app';
import {ChannelType, Language, OrderRecord, TelegramWebAppUser} from '../types';

interface TelegramMainButton {
  text: string;
  color: string;
  textColor: string;
  isVisible: boolean;
  isActive: boolean;
  show: () => void;
  hide: () => void;
  enable: () => void;
  disable: () => void;
  setText: (text: string) => void;
  onClick: (cb: () => void) => void;
  offClick: (cb: () => void) => void;
}

interface TelegramBackButton {
  isVisible: boolean;
  show: () => void;
  hide: () => void;
  onClick: (cb: () => void) => void;
  offClick: (cb: () => void) => void;
}

interface TelegramCloudStorage {
  setItem: (
    key: string,
    value: string,
    callback?: (err: string | null, stored?: boolean) => void,
  ) => void;
  getItems: (
    keys: string[],
    callback: (err: string | null, values?: Record<string, string>) => void,
  ) => void;
}

interface TelegramWebAppInstance {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
  };
  viewportStableHeight?: number;
  safeAreaInset?: {top?: number; bottom?: number};
  contentSafeAreaInset?: {top?: number; bottom?: number};
  ready: () => void;
  expand: () => void;
  sendData: (data: string) => void;
  onEvent?: (event: string, cb: () => void) => void;
  offEvent?: (event: string, cb: () => void) => void;
  MainButton: TelegramMainButton;
  BackButton: TelegramBackButton;
  CloudStorage?: TelegramCloudStorage;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}

export interface TelegramCloudDefaults {
  locale?: Language;
  subCity?: string;
  landmark?: string;
  phone?: string;
  recentOrders?: OrderRecord[];
  savedIds?: string[];
}

export type CloudSyncKey =
  | 'locale'
  | 'subCity'
  | 'landmark'
  | 'phone'
  | 'recentOrders'
  | 'savedIds';

export interface ChannelContextValue {
  channel: ChannelType;
  isTelegram: boolean;
  isWhatsAppSource: boolean;
  isAndroidPwa: boolean;
  telegramUser: TelegramWebAppUser | null;
  safeTopPx: number;
  safeBottomPx: number;
  bindMainButton: (label: string | null, onClick?: () => void, disabled?: boolean) => () => void;
  bindBackButton: (visible: boolean, onBack?: () => void) => () => void;
  sendTelegramOrder: (payloadJson: string) => boolean;
  loadTelegramCloudDefaults: () => Promise<TelegramCloudDefaults>;
  syncTelegramCloudKey: (key: CloudSyncKey, value: string) => void;
}

const ChannelContext = createContext<ChannelContextValue | null>(null);

export const ChannelProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [channel, setChannel] = useState<ChannelType>('web');
  const [telegramUser, setTelegramUser] = useState<TelegramWebAppUser | null>(null);
  const [safeTopPx, setSafeTopPx] = useState(0);
  const [safeBottomPx, setSafeBottomPx] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sourceParam = params.get('source');
    const tgWebApp = window.Telegram?.WebApp;
    const isNativeCapacitor = Boolean(window.Capacitor?.isNativePlatform?.());
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as {standalone?: boolean}).standalone === true;

    if (tgWebApp && Boolean(tgWebApp.initData)) {
      tgWebApp.ready();
      tgWebApp.expand();
      setTelegramUser(tgWebApp.initDataUnsafe?.user ?? null);
      setChannel('telegram');

      const syncSafeAreas = () => {
        const top =
          (tgWebApp.safeAreaInset?.top || 0) + (tgWebApp.contentSafeAreaInset?.top || 0);
        const bottom =
          (tgWebApp.safeAreaInset?.bottom || 0) + (tgWebApp.contentSafeAreaInset?.bottom || 0);
        setSafeTopPx(top);
        setSafeBottomPx(bottom);
        if (tgWebApp.viewportStableHeight) {
          document.documentElement.style.setProperty(
            '--tg-viewport-stable-height',
            `${tgWebApp.viewportStableHeight}px`,
          );
        }
      };

      syncSafeAreas();
      tgWebApp.onEvent?.('viewportChanged', syncSafeAreas);
      tgWebApp.onEvent?.('safeAreaChanged', syncSafeAreas);
      return () => {
        tgWebApp.offEvent?.('viewportChanged', syncSafeAreas);
        tgWebApp.offEvent?.('safeAreaChanged', syncSafeAreas);
      };
    }

    if (isNativeCapacitor || isStandalone) {
      setChannel('android_pwa');
      return;
    }

    if (sourceParam === 'whatsapp') {
      setChannel('whatsapp');
      return;
    }

    setChannel('web');
  }, []);

  const bindMainButton = useCallback(
    (label: string | null, onClick?: () => void, disabled = false) => {
      const mainBtn = window.Telegram?.WebApp?.MainButton;
      if (channel !== 'telegram' || !mainBtn) {
        return () => {};
      }

      if (!label) {
        mainBtn.hide();
        return () => {};
      }

      mainBtn.setText(label);
      mainBtn.color = '#059669';
      mainBtn.textColor = '#FFFFFF';
      if (disabled) {
        mainBtn.disable();
      } else {
        mainBtn.enable();
      }
      mainBtn.show();

      if (onClick) {
        mainBtn.onClick(onClick);
      }

      return () => {
        if (onClick) {
          mainBtn.offClick(onClick);
        }
      };
    },
    [channel],
  );

  const bindBackButton = useCallback(
    (visible: boolean, onBack?: () => void) => {
      const tgBack = window.Telegram?.WebApp?.BackButton;
      const cleanups: Array<() => void> = [];

      if (channel === 'telegram' && tgBack) {
        if (visible && onBack) {
          tgBack.show();
          tgBack.onClick(onBack);
          cleanups.push(() => tgBack.offClick(onBack));
        } else {
          tgBack.hide();
        }
      }

      if (visible && onBack) {
        const listenerPromise = CapacitorApp.addListener('backButton', () => {
          onBack();
        });
        cleanups.push(() => {
          listenerPromise.then((handle) => handle.remove()).catch(() => {});
        });
      }

      return () => {
        cleanups.forEach((fn) => fn());
      };
    },
    [channel],
  );

  const sendTelegramOrder = useCallback(
    (payloadJson: string) => {
      const tgWebApp = window.Telegram?.WebApp;
      if (channel === 'telegram' && tgWebApp?.sendData) {
        try {
          tgWebApp.sendData(payloadJson);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    },
    [channel],
  );

  const loadTelegramCloudDefaults = useCallback((): Promise<TelegramCloudDefaults> => {
    const cloud = window.Telegram?.WebApp?.CloudStorage;
    if (!window.Telegram?.WebApp?.initData || !cloud) {
      return Promise.resolve({});
    }

    return new Promise((resolve) => {
      try {
        cloud.getItems(
          ['locale', 'subCity', 'landmark', 'phone', 'recentOrders', 'savedIds'],
          (err, values) => {
            if (err || !values) {
              resolve({});
              return;
            }
            let recentOrders: OrderRecord[] | undefined;
            if (values.recentOrders) {
              try {
                const parsed = JSON.parse(values.recentOrders) as OrderRecord[];
                if (Array.isArray(parsed)) {
                  recentOrders = parsed;
                }
              } catch {
                recentOrders = undefined;
              }
            }
            let savedIds: string[] | undefined;
            if (values.savedIds) {
              try {
                const parsed = JSON.parse(values.savedIds) as string[];
                if (Array.isArray(parsed)) {
                  savedIds = parsed.filter((id): id is string => typeof id === 'string');
                }
              } catch {
                savedIds = undefined;
              }
            }
            resolve({
              locale: values.locale === 'ti' ? 'ti' : values.locale === 'en' ? 'en' : undefined,
              subCity: values.subCity || undefined,
              landmark: values.landmark || undefined,
              phone: values.phone || undefined,
              recentOrders,
              savedIds,
            });
          },
        );
      } catch {
        resolve({});
      }
    });
  }, []);

  const syncTelegramCloudKey = useCallback((key: CloudSyncKey, value: string) => {
    const cloud = window.Telegram?.WebApp?.CloudStorage;
    if (!window.Telegram?.WebApp?.initData || !cloud) return;
    try {
      cloud.setItem(key, value.slice(0, 4096));
    } catch {
      // Ignore Telegram CloudStorage size/platform errors
    }
  }, []);

  return (
    <ChannelContext.Provider
      value={{
        channel,
        isTelegram: channel === 'telegram',
        isWhatsAppSource: channel === 'whatsapp',
        isAndroidPwa: channel === 'android_pwa',
        telegramUser,
        safeTopPx,
        safeBottomPx,
        bindMainButton,
        bindBackButton,
        sendTelegramOrder,
        loadTelegramCloudDefaults,
        syncTelegramCloudKey,
      }}
    >
      {children}
    </ChannelContext.Provider>
  );
};

export function useChannelContext(): ChannelContextValue {
  const ctx = useContext(ChannelContext);
  if (!ctx) {
    throw new Error('useChannelContext must be used inside <ChannelProvider>');
  }
  return ctx;
}
