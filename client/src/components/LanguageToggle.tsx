import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";

interface LanguageToggleProps {
  className?: string;
}

/** Tombol ganti bahasa ID ⇄ EN — gaya disamakan dengan ThemeToggle. */
export function LanguageToggle({ className }: LanguageToggleProps) {
  const { lang, setLang } = useLang();
  const isEn = lang === "en";

  return (
    <button
      onClick={() => setLang(isEn ? "id" : "en")}
      aria-label={isEn ? "Ganti ke Bahasa Indonesia" : "Switch to English"}
      title={isEn ? "Bahasa Indonesia" : "English"}
      className={cn(
        "p-2 rounded-lg transition-colors flex items-center gap-0.5 text-xs font-semibold whitespace-nowrap",
        "text-muted-foreground hover:text-foreground hover:bg-muted",
        className
      )}
    >
      <span className={cn(isEn && "opacity-50")}>ID</span>
      <span className="opacity-40">/</span>
      <span className={cn(!isEn && "opacity-50")}>EN</span>
    </button>
  );
}
