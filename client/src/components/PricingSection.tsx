import { motion } from "framer-motion";
import { Calendar, MessageCircle, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/SectionHeading";
import { useUnits } from "@/hooks/use-units";
import { computePricing } from "@shared/pricing";
import { WHATSAPP_URL } from "@shared/contact";
import { useLang, type Lang } from "@/lib/i18n";

const FALLBACK_RATE = 600_000; // dipakai hanya saat /api/units belum selesai fetch

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtIDR(n: number) {
  return "Rp " + n.toLocaleString("id-ID");
}

// Bangun tier harga (per-malam, 1/2/3 minggu) dari satu harga dasar per malam.
// Diskon dihitung via computePricing() — satu sumber kebenaran yang sama
// dipakai server & booking form, jadi selalu konsisten dengan email & total tagihan.
function buildTiers(pricePerNight: number, lang: Lang) {
  const en = lang === "en";
  const nightly = computePricing(pricePerNight, 1);
  const week1 = computePricing(pricePerNight, 7);
  const week2 = computePricing(pricePerNight, 14);
  const week3 = computePricing(pricePerNight, 21);

  return [
    {
      id: "nightly",
      label: en ? "Per Night" : "Per Malam",
      duration: en ? "1–6 nights" : "1–6 malam",
      normalTotal: null as number | null,
      finalTotal: null as number | null,
      perNight: nightly.pricePerNight,
      discount: null as number | null,
      savingsAmount: null as number | null,
      note: en ? "Standard nightly rate" : "Tarif standar per malam",
      highlight: true,
    },
    {
      id: "week1",
      label: en ? "1 Week" : "1 Minggu",
      duration: en ? "7 nights" : "7 malam",
      normalTotal: week1.baseSubtotal,
      finalTotal: week1.stayTotal,
      perNight: Math.round(week1.stayTotal / week1.nights),
      discount: week1.discountPct,
      savingsAmount: week1.discountAmount,
      note: en ? `${week1.discountPct}% off the standard rate` : `Hemat ${week1.discountPct}% dari tarif normal`,
      highlight: false,
    },
    {
      id: "week2",
      label: en ? "2 Weeks" : "2 Minggu",
      duration: en ? "14 nights" : "14 malam",
      normalTotal: week2.baseSubtotal,
      finalTotal: week2.stayTotal,
      perNight: Math.round(week2.stayTotal / week2.nights),
      discount: week2.discountPct,
      savingsAmount: week2.discountAmount,
      note: en ? `${week2.discountPct}% off the standard rate` : `Hemat ${week2.discountPct}% dari tarif normal`,
      highlight: false,
    },
    {
      id: "week3",
      label: en ? "3 Weeks" : "3 Minggu",
      duration: en ? "21 nights" : "21 malam",
      normalTotal: week3.baseSubtotal,
      finalTotal: week3.stayTotal,
      perNight: Math.round(week3.stayTotal / week3.nights),
      discount: week3.discountPct,
      savingsAmount: week3.discountAmount,
      note: en ? `${week3.discountPct}% off the standard rate` : `Hemat ${week3.discountPct}% dari tarif normal`,
      highlight: false,
    },
  ];
}

// ── Component ─────────────────────────────────────────────────────────────────
interface PricingSectionProps {
  onOpenBooking?: () => void;
}

export function PricingSection({ onOpenBooking }: PricingSectionProps) {
  const { data: units = [] } = useUnits();
  const { lang, t } = useLang();
  // Harga dasar diambil dari unit termurah — semua unit dipatok harga sama saat ini;
  // kalau nanti beda, tabel ini tetap konsisten menampilkan harga "mulai dari".
  const pricePerNight = units.length > 0
    ? Math.min(...units.map((u) => u.pricePerNight))
    : FALLBACK_RATE;
  const TIERS = buildTiers(pricePerNight, lang);

  return (
    <section id="pricing" className="py-20 bg-background">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading
          title={t("Tarif Menginap", "Room Rates")}
          subtitle={t("Harga Transparan · Tanpa Biaya Tersembunyi", "Transparent Pricing · No Hidden Fees")}
        />

        {/* Anchor note */}
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-center text-muted-foreground text-sm mb-10 -mt-2"
        >
          {lang === "en" ? (
            <>Rates are for <strong className="text-foreground">one entire unit</strong> — 100% privacy, never shared with other guests.</>
          ) : (
            <>Tarif berlaku untuk <strong className="text-foreground">satu unit penuh</strong> — privasi 100%, tidak berbagi dengan tamu lain.</>
          )}
        </motion.p>

        {/* Tier cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-8">
          {TIERS.map((tier, i) => (
            <motion.div
              key={tier.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45, delay: i * 0.08 }}
              className={`relative rounded-2xl border p-4 sm:p-5 flex flex-col transition-shadow hover:shadow-md ${
                tier.highlight
                  ? "bg-primary text-white border-primary shadow-lg shadow-primary/20"
                  : "bg-card border-border/60"
              }`}
            >
              {/* "Terpopuler" badge */}
              {tier.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-amber-400 text-amber-900 text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full shadow-sm">
                  {t("Terpopuler", "Most Popular")}
                </div>
              )}

              {/* Duration label */}
              <div className={`text-xs font-semibold uppercase tracking-widest mb-3 ${tier.highlight ? "text-white/70" : "text-muted-foreground"}`}>
                {tier.label}
              </div>

              {/* Duration clarifier */}
              <div className={`text-[11px] mb-4 ${tier.highlight ? "text-white/60" : "text-muted-foreground/70"}`}>
                {tier.duration}
              </div>

              {/* ── Nightly (base) card ── */}
              {tier.id === "nightly" && (
                <div className="flex-1">
                  <div className={`text-2xl sm:text-3xl font-bold font-display tabular-nums leading-none ${tier.highlight ? "text-white" : "text-primary"}`}>
                    {fmtIDR(pricePerNight)}
                  </div>
                  <div className={`text-xs mt-1 ${tier.highlight ? "text-white/70" : "text-muted-foreground"}`}>{t("per malam", "per night")}</div>
                </div>
              )}

              {/* ── Discount cards ── */}
              {tier.id !== "nightly" && tier.normalTotal !== null && tier.finalTotal !== null && (
                <div className="flex-1 flex flex-col">
                  {/* Discount % badge — prominent red pill */}
                  <div className="mb-3 self-start inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-red-600 text-white shadow-sm">
                    <Check className="w-3 h-3" />
                    {t(`Diskon ${tier.discount}%`, `${tier.discount}% Off`)}
                  </div>

                  {/* Per-night — HERO number */}
                  <div className={`text-xl sm:text-2xl font-bold font-display tabular-nums leading-tight ${tier.highlight ? "text-white" : "text-primary"}`}>
                    {fmtIDR(tier.perNight)}
                  </div>
                  <div className={`text-xs mt-0.5 mb-3 ${tier.highlight ? "text-white/70" : "text-muted-foreground"}`}>
                    {t("/ malam", "/ night")}
                  </div>

                  {/* Total — de-emphasized footnote */}
                  <div className={`text-[11px] tabular-nums ${tier.highlight ? "text-white/50" : "text-muted-foreground/60"}`}>
                    {t(`Total ${tier.duration}:`, `Total for ${tier.duration}:`)}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs tabular-nums line-through ${tier.highlight ? "text-white/35" : "text-muted-foreground/40"}`}>
                      {fmtIDR(tier.normalTotal)}
                    </span>
                    <span className={`text-xs tabular-nums font-semibold ${tier.highlight ? "text-white/70" : "text-muted-foreground/80"}`}>
                      {fmtIDR(tier.finalTotal)}
                    </span>
                  </div>

                  {/* Savings amount */}
                  {tier.savingsAmount !== null && (
                    <div className={`mt-3 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full self-start ${
                      tier.highlight
                        ? "bg-white/15 text-white"
                        : "bg-green-50 text-green-700 border border-green-200"
                    }`}>
                      {t("Hemat", "Save")} {fmtIDR(tier.savingsAmount)}
                    </div>
                  )}
                </div>
              )}

              {/* Note */}
              <div className={`text-[10px] mt-4 pt-3 border-t ${tier.highlight ? "border-white/20 text-white/50" : "border-border/60 text-muted-foreground/60"}`}>
                {tier.note}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Long stay — contact only, no price shown */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.35 }}
          className="rounded-2xl border border-border/60 bg-secondary/40 px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6"
        >
          <div className="flex-1">
            <p className="font-semibold text-sm text-foreground mb-1">Extended Stay &amp; Long Stay</p>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-lg">
              {t(
                "Tersedia penawaran khusus untuk extended stay & long stay (lebih dari 30 malam). Silakan hubungi kami untuk informasi lebih lanjut.",
                "Special offers are available for extended & long stays (more than 30 nights). Please contact us for more details."
              )}
            </p>
          </div>
          <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="rounded-full px-5 h-9 text-xs font-semibold border-primary/40 text-primary hover:bg-primary/5 gap-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {t("Hubungi Kami", "Contact Us")}
            </Button>
          </a>
        </motion.div>

        {/* Deposit + CTA */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.45 }}
          className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6 pt-6 border-t border-border/50"
        >
          <p className="text-xs text-muted-foreground text-center sm:text-left">
            {t(
              "+ Deposit jaminan Rp 500.000 — dikembalikan setelah check-out & pengecekan unit.",
              "+ Rp 500.000 security deposit — refunded after check-out & unit inspection."
            )}
          </p>
          <Button
            onClick={onOpenBooking}
            className="rounded-full px-6 h-10 text-sm font-semibold gap-2 shrink-0"
          >
            <Calendar className="w-4 h-4" />
            {t("Cek Ketersediaan & Pesan", "Check Availability & Book")}
          </Button>
        </motion.div>
      </div>
    </section>
  );
}
