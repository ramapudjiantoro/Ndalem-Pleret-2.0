import { createContext, useContext, useEffect, useState } from "react";
import { id as idLocale, enUS } from "date-fns/locale";

// =============================================================================
// i18n sederhana untuk halaman publik (ID / EN).
// Teks ditulis berdampingan langsung di komponen: t("Teks Indonesia", "English text").
// Pilihan bahasa disimpan di localStorage ("lang"); default Bahasa Indonesia.
// Dashboard admin sengaja tidak diterjemahkan.
// =============================================================================

export type Lang = "id" | "en";

const STORAGE_KEY = "lang";

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "id",
  setLang: () => {},
});

function readStoredLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "id";
  } catch {
    return "id";
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readStoredLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function setLang(next: Lang) {
    setLangState(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* abaikan */ }
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  const { lang, setLang } = useContext(LanguageContext);
  /** Pilih teks sesuai bahasa aktif: t("Indonesia", "English"). */
  function t<T>(idText: T, enText: T): T {
    return lang === "en" ? enText : idText;
  }
  return {
    lang,
    setLang,
    t,
    dateLocale: lang === "en" ? enUS : idLocale,
  };
}

export const DAYS = {
  id: ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
} as const;

export const MONTHS = {
  id: ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"],
  en: ["January","February","March","April","May","June","July","August","September","October","November","December"],
} as const;

/** "malam" / "night(s)" dengan bentuk tunggal-jamak yang benar untuk EN. */
export function nightsLabel(n: number, lang: Lang) {
  if (lang === "en") return `${n} ${n === 1 ? "night" : "nights"}`;
  return `${n} malam`;
}

/**
 * Label paket diskon sesuai bahasa. Versi ID memakai label dari shared/pricing
 * (sama dengan email & server); versi EN dibangun dari jumlah malam yang sama.
 */
export function discountLabelFor(nights: number, idLabel: string, lang: Lang) {
  if (lang !== "en") return idLabel;
  if (nights >= 21) return `3 weeks (${nights} nights)`;
  if (nights >= 14) return `2 weeks (${nights} nights)`;
  if (nights >= 7) return `1 week (${nights} nights)`;
  return "";
}
