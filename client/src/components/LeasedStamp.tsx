import { useLang, MONTHS, type Lang } from "@/lib/i18n";

/** Bulan unit tersedia lagi = sehari setelah tanggal sewa terakhir. "2027-08-16" → "Agustus 2027" */
export function availableAgainLabel(leasedUntil: string, lang: Lang): string {
  const d = new Date(leasedUntil + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  const month = `${MONTHS[lang][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return lang === "en" ? `Available again ${month}` : `Tersedia lagi ${month}`;
}

/**
 * Cap merah "Sedang Dikontrak" di atas foto unit. Induknya harus `relative`.
 * Tidak menangkap klik, jadi foto di bawahnya tetap bisa dibuka.
 */
export function LeasedStamp({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const { t } = useLang();
  const box = {
    sm: "w-[88px] h-[88px] text-[10px]",
    md: "w-[88px] h-[88px] mb-7 sm:mb-0 sm:w-32 sm:h-32 text-[10px] sm:text-sm", // mb: beri ruang nama unit di HP
    lg: "w-36 h-36 sm:w-44 sm:h-44 text-base sm:text-xl",
  }[size];

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/35 pointer-events-none">
      <div className={`${box} -rotate-12 rounded-full border-4 border-red-600 bg-white/90 p-1 shadow-xl`}>
        <div className="w-full h-full rounded-full border border-red-600 flex items-center justify-center text-center font-extrabold uppercase leading-tight text-red-600">
          <span>{t("Sedang", "Rented")}<br />{t("Dikontrak", "Out")}</span>
        </div>
      </div>
    </div>
  );
}
