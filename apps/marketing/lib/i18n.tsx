import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

type Locale = 'id' | 'en';

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

// Load messages
const messages: Record<Locale, any> = {
  id: null,
  en: null,
};

// Load messages synchronously (in production, use dynamic import)
async function loadMessages(locale: Locale) {
  if (messages[locale]) return messages[locale];
  try {
    const res = await fetch(`/locales/${locale}.json`);
    const data = await res.json();
    messages[locale] = data;
    return data;
  } catch {
    return {};
  }
}

// Get nested value from object using dot notation
function getNestedValue(obj: any, path: string): string | undefined {
  return path.split('.').reduce((current, key) => current?.[key], obj);
}

// Interpolate params in string
function interpolate(str: string, params?: Record<string, string | number>): string {
  if (!params) return str;
  return str.replace(/\{(\w+)\}/g, (_, key) => String(params[key] ?? `{${key}}`));
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('id');
  const [msgs, setMsgs] = useState<any>({});

  useEffect(() => {
    // Load saved locale from localStorage
    const saved = localStorage.getItem('locale') as Locale;
    if (saved && (saved === 'id' || saved === 'en')) {
      setLocaleState(saved);
    }
  }, []);

  useEffect(() => {
    loadMessages(locale).then((data) => {
      setMsgs(data);
    });
  }, [locale]);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem('locale', newLocale);
    // Update HTML lang attribute
    document.documentElement.lang = newLocale;
  };

  const t = (key: string, params?: Record<string, string | number>): string => {
    const value = getNestedValue(msgs, key);
    if (value === undefined) {
      // Fallback to key if not found
      return key;
    }
    return interpolate(value, params);
  };

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return context;
}

export function useTranslation() {
  const { t } = useI18n();
  return { t };
}