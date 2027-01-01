import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { format, differenceInCalendarDays, addDays, isBefore, isAfter, isToday, isSameDay } from "date-fns";
import { X, ChevronLeft, ChevronRight, Check, Copy, ExternalLink, Loader2, AlertTriangle, BedDouble, Users, Calendar, Phone, Mail, User, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUnits } from "@/hooks/use-units";
import { LeasedStamp, availableAgainLabel } from "@/components/LeasedStamp";
import { formatIDR } from "@shared/format";
import { PriceDisplay } from "@/components/PriceDisplay";
import { useAvailability } from "@/hooks/use-availability";
import { useQueryClient } from "@tanstack/react-query";
import { bookedPricePerNight, computePricing, DEPOSIT } from "@shared/pricing";
import { WHATSAPP_NUMBER } from "@shared/contact";
import { useLang, DAYS, MONTHS, nightsLabel, discountLabelFor } from "@/lib/i18n";

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedUnitId?: number | null;
}

type Step = 1 | 2 | 3 | 4; // 1=unit+dates, 2=guest info, 3=payment, 4=confirmation

// Preview foto ruang keluarga per unit (ID sesuai DB)
const UNIT_PREVIEW: Record<number, string> = {
  1: "/belakang/ruang-keluarga.jpg",
  2: "/tengah/ruang-keluarga.jpg",
};
// Harga & DEPOSIT dari @shared/pricing (satu sumber kebenaran).


// ─── Mini Calendar ────────────────────────────────────────────────────────────
function MiniCalendar({
  month, year, checkIn, checkOut, unavailableDates, onSelectDate, hoveredDate, setHoveredDate,
}: {
  month: number; year: number;
  checkIn: Date | null; checkOut: Date | null;
  unavailableDates: string[];
  onSelectDate: (d: Date) => void;
  hoveredDate: Date | null;
  setHoveredDate: (d: Date | null) => void;
}) {
  const { lang } = useLang();
  const today = new Date(); today.setHours(0,0,0,0);
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startPad = firstDay.getDay();

  const unavailSet = new Set(unavailableDates);

  const cells: (Date | null)[] = [];
  for (let i = 0; i < startPad; i++) cells.push(null);
  for (let d = 1; d <= lastDay.getDate(); d++) cells.push(new Date(year, month, d));

  function getStatus(date: Date) {
    if (!date) return "empty";
    const ds = format(date, "yyyy-MM-dd");
    if (isBefore(date, today)) return "past";
    if (unavailSet.has(ds)) return "unavailable";

    const rangeEnd = hoveredDate && checkIn && !checkOut ? hoveredDate : checkOut;
    if (checkIn && isSameDay(date, checkIn)) return "check-in";
    if (checkOut && isSameDay(date, checkOut)) return "check-out";
    if (checkIn && rangeEnd && date > checkIn && date < rangeEnd) return "in-range";
    return "available";
  }

  return (
    <div className="select-none">
      <div className="grid grid-cols-7 gap-0.5 mb-1">
        {DAYS[lang].map((d) => (
          <div key={d} className="text-center text-xs text-muted-foreground py-1 font-medium">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((date, i) => {
          if (!date) return <div key={`pad-${i}`} />;
          const status = getStatus(date);
          const isDisabled = status === "past" || status === "unavailable";
          return (
            <button
              key={date.toISOString()}
              disabled={isDisabled}
              onClick={() => !isDisabled && onSelectDate(date)}
              onMouseEnter={() => !isDisabled && setHoveredDate(date)}
              onMouseLeave={() => setHoveredDate(null)}
              className={[
                "h-9 w-full text-xs rounded-lg transition-colors font-medium relative",
                status === "past" && "text-muted-foreground/25 cursor-not-allowed pointer-events-none",
                status === "unavailable" && "bg-gray-100 dark:bg-gray-800 text-gray-300 dark:text-gray-600 cursor-not-allowed pointer-events-none select-none",
                status === "available" && "hover:bg-primary/10 text-foreground cursor-pointer",
                status === "check-in" && "bg-primary text-white rounded-l-lg",
                status === "check-out" && "bg-primary text-white rounded-r-lg",
                status === "in-range" && "bg-primary/15 text-primary rounded-none",
                isToday(date) && status === "available" && "border border-primary/40",
              ].filter(Boolean).join(" ")}
            >
              {status === "unavailable" ? (
                <span className="relative">
                  {date.getDate()}
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="block w-4 h-px bg-gray-300 dark:bg-gray-600 rotate-45" />
                  </span>
                </span>
              ) : date.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── MAIN MODAL ───────────────────────────────────────────────────────────────
export function BookingModal({ isOpen, onClose, preselectedUnitId }: BookingModalProps) {
  const queryClient = useQueryClient();
  const { data: units = [], isLoading: unitsLoading } = useUnits();
  const { lang, t, dateLocale } = useLang();

  const [step, setStep] = useState<Step>(1);
  const [selectedUnitId, setSelectedUnitId] = useState<number | null>(preselectedUnitId ?? null);
  const [checkIn, setCheckIn] = useState<Date | null>(null);
  const [checkOut, setCheckOut] = useState<Date | null>(null);
  const [hoveredDate, setHoveredDate] = useState<Date | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [guestForm, setGuestForm] = useState({ name: "", phone: "", email: "", guestCount: "2", notes: "" });
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState<any>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const { data: availData } = useAvailability(selectedUnitId, 4);
  const unavailableDates = availData?.unavailableDates ?? [];

  const selectedUnit = units.find((u) => u.id === selectedUnitId) ?? null;
  const nights = checkIn && checkOut ? differenceInCalendarDays(checkOut, checkIn) : 0;

  // Setelah booking tersimpan, tagihan QRIS mengikuti angka yang dicatat server.
  const pricePerNight = step === 3 && bookingResult
    ? bookedPricePerNight(bookingResult)
    : selectedUnit?.pricePerNight ?? 0;

  // ── Pricing with discount (stayTotal = tarif menginap setelah diskon) ────────
  const { baseSubtotal, discountPct, discountLabel: discountLabelId, discountAmount, stayTotal, grandTotal: total } =
    computePricing(pricePerNight, nights);
  const discountLabel = discountLabelFor(nights, discountLabelId, lang);
  const nightsText = nightsLabel(nights, lang);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      queryClient.invalidateQueries({ queryKey: ["units"] }); // pastikan harga terbaru
      setStep(1);
      setSelectedUnitId(preselectedUnitId ?? null);
      setCheckIn(null); setCheckOut(null);
      setGuestForm({ name: "", phone: "", email: "", guestCount: "2", notes: "" });
      setFormError(""); setBookingResult(null);
    }
  }, [isOpen, preselectedUnitId]);

  function handleDateSelect(date: Date) {
    if (!checkIn || (checkIn && checkOut)) {
      setCheckIn(date); setCheckOut(null);
    } else {
      if (!isAfter(date, checkIn)) {
        setCheckIn(date); setCheckOut(null); return;
      }
      const cur = addDays(checkIn, 1);
      while (isBefore(cur, date)) {
        if (unavailableDates.includes(format(cur, "yyyy-MM-dd"))) {
          setCheckIn(date); setCheckOut(null); return;
        }
        cur.setDate(cur.getDate() + 1);
      }
      setCheckOut(date);
    }
  }

  function handleStep1Continue() {
    if (!selectedUnitId) { setFormError(t("Pilih unit terlebih dahulu", "Please choose a unit first")); return; }
    if (selectedUnit?.leasedUntil) { setFormError(t("Unit ini sedang dikontrak. Silakan pilih unit lain.", "This unit is currently rented out. Please choose another unit.")); return; }
    if (!checkIn || !checkOut) { setFormError(t("Pilih tanggal check-in dan check-out", "Please select your check-in and check-out dates")); return; }
    if (!isAfter(checkOut, checkIn)) { setFormError(t("Check-out harus minimal 1 malam setelah check-in", "Check-out must be at least 1 night after check-in")); return; }

    const cur = new Date(checkIn);
    while (cur < checkOut) {
      if (unavailableDates.includes(format(cur, "yyyy-MM-dd"))) {
        setCheckIn(null); setCheckOut(null);
        setFormError(t("Sebagian tanggal yang Anda pilih sudah penuh. Silakan pilih tanggal lain.", "Some of the dates you selected are already booked. Please choose other dates."));
        return;
      }
      cur.setDate(cur.getDate() + 1);
    }

    setFormError(""); setStep(2);
  }

  // Booking dibuat saat customer klik "Lanjut ke Pembayaran" (step 2 → 3)
  // agar kode pesanan sudah ada saat halaman QRIS tampil.
  async function handleStep2Continue() {
    const { name, phone, email, guestCount } = guestForm;
    if (!name.trim() || name.trim().length < 2) { setFormError(t("Nama harus minimal 2 karakter", "Name must be at least 2 characters")); return; }
    if (!phone.trim() || phone.trim().length < 9) { setFormError(t("Nomor HP tidak valid", "Invalid phone number")); return; }
    if (!email.trim() || !email.includes("@")) { setFormError(t("Email tidak valid", "Invalid email address")); return; }
    if (!guestCount || parseInt(guestCount) < 1) { setFormError(t("Jumlah tamu harus diisi", "Please enter the number of guests")); return; }
    if (!selectedUnitId || !checkIn || !checkOut) return;

    setFormError(""); setIsSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId: selectedUnitId,
          guestName: name,
          guestPhone: phone,
          guestEmail: email,
          checkIn: format(checkIn, "yyyy-MM-dd"),
          checkOut: format(checkOut, "yyyy-MM-dd"),
          guestCount: parseInt(guestCount),
          notes: guestForm.notes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          queryClient.invalidateQueries({ queryKey: ["availability"] });
          setCheckIn(null); setCheckOut(null);
          setFormError(t("Tanggal tersebut baru saja dipesan oleh tamu lain. Pilih tanggal lain.", "Those dates were just booked by another guest. Please choose other dates."));
          setStep(1);
        } else {
          setFormError(data.message || t("Terjadi kesalahan, coba lagi", "Something went wrong, please try again"));
        }
        return;
      }
      setBookingResult(data);
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      setStep(3);
    } catch {
      setFormError(t("Koneksi gagal, periksa internet Anda", "Connection failed, please check your internet"));
    } finally {
      setIsSubmitting(false);
    }
  }

  // Step 3 → 4: booking sudah ada, tombol ini hanya lanjut ke halaman sukses
  function handleConfirmPayment() {
    setStep(4);
  }

  function copyRef() {
    if (bookingResult?.bookingRef) {
      navigator.clipboard.writeText(bookingResult.bookingRef);
      setCopiedRef(true); setTimeout(() => setCopiedRef(false), 2000);
    }
  }

  function buildWhatsApp() {
    if (!bookingResult) return "#";
    const fmtDate = (d: Date | null) => (d ? format(d, "dd MMMM yyyy", { locale: dateLocale }) : "");
    if (lang === "en") {
      const discountLineEn = discountPct > 0
        ? `Discount (${discountPct}%): -${formatIDR(discountAmount)}\n`
        : "";
      const msgEn = encodeURIComponent(
        `Hello Ndalem Pleret! I've just made a booking with code: *${bookingResult.bookingRef}*\n\n` +
        `Name: ${guestForm.name}\n` +
        `Unit: ${selectedUnit?.name}\n` +
        `Check-in: ${fmtDate(checkIn)}\n` +
        `Check-out: ${fmtDate(checkOut)}\n` +
        `Duration: ${nightsText}\n` +
        discountLineEn +
        `Total Payment: ${formatIDR(total)}\n\n` +
        `I've completed the payment via QRIS. Please confirm my booking. Thank you!\n\n📎 *My transfer receipt/payment screenshot is attached to this message.*`
      );
      return `https://wa.me/${WHATSAPP_NUMBER}?text=${msgEn}`;
    }
    const discountLine = discountPct > 0
      ? `Diskon ${discountLabel} (${discountPct}%): -${formatIDR(discountAmount)}\n`
      : "";
    const msg = encodeURIComponent(
      `Halo Ndalem Pleret! Saya baru saja melakukan pemesanan dengan kode: *${bookingResult.bookingRef}*\n\n` +
      `Nama: ${guestForm.name}\n` +
      `Unit: ${selectedUnit?.name}\n` +
      `Check-in: ${checkIn ? format(checkIn, "dd MMMM yyyy", { locale: dateLocale }) : ""}\n` +
      `Check-out: ${checkOut ? format(checkOut, "dd MMMM yyyy", { locale: dateLocale }) : ""}\n` +
      `Durasi: ${nights} malam\n` +
      discountLine +
      `Total Bayar: ${formatIDR(total)}\n\n` +
      `Saya sudah melakukan pembayaran via QRIS. Mohon konfirmasinya. Terima kasih!\n\n📎 *Bukti transfer/screenshot pembayaran saya lampirkan bersama pesan ini.*`
    );
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${msg}`;
  }

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Modal */}
        <motion.div
          initial={{ opacity: 0, y: 60, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 60, scale: 0.97 }}
          transition={{ type: "spring", damping: 28, stiffness: 300 }}
          className="relative z-10 w-full sm:max-w-2xl bg-background rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 bg-white dark:bg-card">
            <div>
              <h2 className="text-lg font-bold font-display text-foreground">
                {step === 1 && t("Pilih Tanggal", "Choose Your Dates")}
                {step === 2 && t("Detail Tamu", "Guest Details")}
                {step === 3 && t("Pembayaran", "Payment")}
                {step === 4 && t("Pemesanan Berhasil!", "Booking Successful!")}
              </h2>
              {step < 4 && (
                <div className="flex gap-1.5 mt-1">
                  {[1,2,3].map((s) => (
                    <div key={s} className={`h-1 rounded-full transition-all ${s <= step ? "bg-primary w-6" : "bg-muted w-3"}`} />
                  ))}
                </div>
              )}
            </div>
            <button onClick={onClose} className="p-2 rounded-full hover:bg-muted transition-colors">
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto">

            {/* ── STEP 1: Unit + Dates ── */}
            {step === 1 && (
              <div className="p-6 space-y-6">
                {/* Unit Selection */}
                <div>
                  <Label className="text-sm font-semibold text-foreground mb-3 block">{t("Pilih Unit", "Choose a Unit")}</Label>
                  {unitsLoading ? (
                    <div className="flex gap-2"><Loader2 className="animate-spin w-4 h-4" /><span className="text-sm text-muted-foreground">{t("Memuat unit...", "Loading units...")}</span></div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {units.map((unit) => (
                        <button
                          key={unit.id}
                          disabled={!!unit.leasedUntil}
                          onClick={() => setSelectedUnitId(unit.id)}
                          className={`disabled:cursor-not-allowed relative text-left rounded-xl border-2 transition-all overflow-hidden ${selectedUnitId === unit.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/40 bg-white dark:bg-card/60"}`}
                        >
                          {UNIT_PREVIEW[unit.id] && (
                            <div className="relative w-full h-28 overflow-hidden">
                              <img
                                src={UNIT_PREVIEW[unit.id]}
                                alt={t(`Ruang keluarga ${unit.name}`, `${unit.name} living room`)}
                                className="w-full h-full object-cover"
                              />
                              {unit.leasedUntil && <LeasedStamp size="sm" />}
                            </div>
                          )}
                          <div className="p-3">
                            <div className="font-semibold text-sm text-foreground">{unit.name}</div>
                            <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1"><BedDouble className="w-3.5 h-3.5" /> {unit.bedrooms} {t("kamar", unit.bedrooms === 1 ? "bedroom" : "bedrooms")}</span>
                              <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {t(`maks ${unit.maxGuests} tamu`, `max ${unit.maxGuests} guests`)}</span>
                            </div>
                            <div className="mt-1.5 flex items-end gap-1">
                              <PriceDisplay currentPrice={unit.pricePerNight} size="sm" />
                              <span className="text-xs text-muted-foreground pb-0.5">{t("/malam", "/night")}</span>
                            </div>
                            {unit.leasedUntil && (
                              <p className="mt-1.5 text-xs font-semibold text-red-600 dark:text-red-400">{availableAgainLabel(unit.leasedUntil, lang)}</p>
                            )}
                          </div>
                          {selectedUnitId === unit.id && (
                            <div className="absolute top-2 right-2 bg-primary rounded-full p-0.5"><Check className="w-3 h-3 text-white" /></div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Date Picker */}
                <div>
                  <Label className="text-sm font-semibold text-foreground mb-3 block">{t("Pilih Tanggal Menginap", "Select Your Stay Dates")}</Label>
                  <div className="flex items-center gap-3 mb-2 text-xs flex-wrap">
                    <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-primary"></span> {t("Dipilih", "Selected")}</span>
                    <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-primary/15 border border-primary/30"></span> {t("Rentang", "Range")}</span>
                    <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-600"></span> {t("Penuh", "Booked")}</span>
                  </div>

                  {formError && (
                    <div className="flex items-center gap-2 text-red-600 dark:text-red-400 text-xs bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800/50 px-3 py-2 rounded-lg mb-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />{formError}
                    </div>
                  )}

                  {/* Calendar nav */}
                  <div className="flex items-center justify-between mb-3">
                    <button onClick={() => setCalendarMonth((m) => { const n = new Date(m); n.setMonth(n.getMonth() - 1); return n; })}
                      disabled={calendarMonth <= new Date(new Date().getFullYear(), new Date().getMonth(), 1)}
                      className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-30 transition-colors">
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-semibold">{MONTHS[lang][calendarMonth.getMonth()]} {calendarMonth.getFullYear()}</span>
                    <button onClick={() => setCalendarMonth((m) => { const n = new Date(m); n.setMonth(n.getMonth() + 1); return n; })}
                      className="p-1.5 rounded-lg hover:bg-muted transition-colors">
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <MiniCalendar
                    month={calendarMonth.getMonth()}
                    year={calendarMonth.getFullYear()}
                    checkIn={checkIn} checkOut={checkOut}
                    unavailableDates={unavailableDates}
                    onSelectDate={handleDateSelect}
                    hoveredDate={hoveredDate}
                    setHoveredDate={setHoveredDate}
                  />

                  {/* Date summary */}
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className={`p-3 rounded-xl border ${checkIn ? "bg-primary/5 border-primary/30" : "bg-muted border-border"}`}>
                      <div className="text-xs text-muted-foreground mb-0.5">Check-in</div>
                      <div className="font-semibold text-sm">{checkIn ? format(checkIn, "dd MMM yyyy", { locale: dateLocale }) : "—"}</div>
                    </div>
                    <div className={`p-3 rounded-xl border ${checkOut ? "bg-primary/5 border-primary/30" : "bg-muted border-border"}`}>
                      <div className="text-xs text-muted-foreground mb-0.5">Check-out</div>
                      <div className="font-semibold text-sm">{checkOut ? format(checkOut, "dd MMM yyyy", { locale: dateLocale }) : "—"}</div>
                    </div>
                  </div>

                  {/* Nights preview — with discount hint if applicable */}
                  {nights > 0 && selectedUnit && (
                    <div className="mt-3 p-3 bg-primary/5 border border-primary/20 rounded-xl text-sm space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">{formatIDR(selectedUnit.pricePerNight)} × {nightsText}</span>
                        <span className={discountPct > 0 ? "line-through text-muted-foreground/60" : "font-bold text-foreground"}>
                          {formatIDR(baseSubtotal)}
                        </span>
                      </div>
                      {discountPct > 0 && (
                        <>
                          <div className="flex items-center justify-between text-green-700 dark:text-green-400">
                            <span className="flex items-center gap-1 text-xs"><Tag className="w-3 h-3" /> {t("Diskon", "Discount:")} {discountLabel} ({discountPct}%)</span>
                            <span className="text-xs font-semibold">−{formatIDR(discountAmount)}</span>
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-primary/15">
                            <span className="font-semibold text-foreground">{nightsText}</span>
                            <span className="font-bold text-primary text-base">{formatIDR(stayTotal)}</span>
                          </div>
                        </>
                      )}
                      {discountPct === 0 && (
                        <div className="text-xs text-muted-foreground/70 pt-0.5">
                          {t("Menginap 7+ malam? Dapatkan diskon hingga 12%.", "Staying 7+ nights? Get up to 12% off.")}
                        </div>
                      )}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* ── STEP 2: Guest Info ── */}
            {step === 2 && (
              <div className="p-6 space-y-4">
                <div className="p-4 bg-secondary/50 rounded-xl text-sm space-y-1 mb-2">
                  <div className="flex items-center gap-2"><BedDouble className="w-4 h-4 text-primary" /><span className="font-semibold">{selectedUnit?.name}</span></div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-4 h-4" />
                    <span>{checkIn && format(checkIn, "dd MMM", { locale: dateLocale })} → {checkOut && format(checkOut, "dd MMM yyyy", { locale: dateLocale })} · {nightsText}</span>
                  </div>
                  {discountPct > 0 && (
                    <div className="flex items-center gap-2 text-green-700 dark:text-green-400 text-xs">
                      <Tag className="w-3.5 h-3.5" />
                      <span>{t(`Diskon ${discountPct}% terapkan`, `${discountPct}% discount applied`)} · {t("Hemat", "You save")} {formatIDR(discountAmount)}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div>
                    <Label htmlFor="guestName" className="text-sm font-medium">{t("Nama Lengkap *", "Full Name *")}</Label>
                    <div className="relative mt-1">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input id="guestName" placeholder={t("Nama pemesan", "Name of the person booking")} className="pl-9"
                        value={guestForm.name} onChange={(e) => setGuestForm((f) => ({ ...f, name: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="guestPhone" className="text-sm font-medium">{t("Nomor WhatsApp / HP *", "WhatsApp / Phone Number *")}</Label>
                    <div className="relative mt-1">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input id="guestPhone" placeholder={t("08XXXXXXXXXX", "+62 8XXXXXXXXXX")} className="pl-9" type="tel"
                        value={guestForm.phone} onChange={(e) => setGuestForm((f) => ({ ...f, phone: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="guestEmail" className="text-sm font-medium">{t("Alamat Email *", "Email Address *")}</Label>
                    <div className="relative mt-1">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input id="guestEmail" placeholder={t("email@anda.com", "you@email.com")} className="pl-9" type="email"
                        value={guestForm.email} onChange={(e) => setGuestForm((f) => ({ ...f, email: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="guestCount" className="text-sm font-medium">{t("Jumlah Tamu", "Number of Guests")}</Label>
                    <div className="relative mt-1">
                      <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input id="guestCount" placeholder="2" className="pl-9" type="number" min="1" max={selectedUnit?.maxGuests ?? 10}
                        value={guestForm.guestCount} onChange={(e) => setGuestForm((f) => ({ ...f, guestCount: e.target.value }))} />
                    </div>
                    {selectedUnit && <p className="text-xs text-muted-foreground mt-1">{t(`Kapasitas maksimal ${selectedUnit.maxGuests} orang`, `Maximum capacity: ${selectedUnit.maxGuests} guests`)}</p>}
                  </div>
                  <div>
                    <Label htmlFor="notes" className="text-sm font-medium">{t("Catatan (opsional)", "Notes (optional)")}</Label>
                    <textarea id="notes" rows={2}
                      placeholder={t("Permintaan khusus, perkiraan jam tiba, dll...", "Special requests, estimated arrival time, etc...")}
                      className="mt-1 w-full border border-input rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring bg-background"
                      value={guestForm.notes} onChange={(e) => setGuestForm((f) => ({ ...f, notes: e.target.value }))} />
                  </div>
                </div>

                {formError && (
                  <div className="flex items-center gap-2 text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800/50 p-3 rounded-lg">
                    <AlertTriangle className="w-4 h-4 shrink-0" />{formError}
                  </div>
                )}
              </div>
            )}

            {/* ── STEP 3: Payment Summary + QRIS ── */}
            {step === 3 && (
              <div className="p-6 space-y-5">
                {/* Order Summary */}
                <div className="bg-secondary/40 rounded-xl p-4 space-y-2.5 text-sm">
                  <h3 className="font-bold text-foreground mb-3">{t("Ringkasan Pemesanan", "Booking Summary")}</h3>

                  {/* Unit & dates */}
                  <div className="flex justify-between text-muted-foreground">
                    <span>{selectedUnit?.name}</span>
                    <span>{nightsText}</span>
                  </div>
                  <div className="text-xs text-muted-foreground -mt-1">
                    {checkIn && format(checkIn, "dd MMM", { locale: dateLocale })} – {checkOut && format(checkOut, "dd MMM yyyy", { locale: dateLocale })}
                  </div>

                  <div className="border-t border-border/40 pt-2.5 space-y-2">
                    {/* Base rate line */}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{formatIDR(pricePerNight)} × {nightsText}</span>
                      <span className={discountPct > 0 ? "line-through text-muted-foreground/50" : ""}>
                        {formatIDR(baseSubtotal)}
                      </span>
                    </div>

                    {/* Discount line — only if applicable */}
                    {discountPct > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="flex items-center gap-1.5 text-green-700 dark:text-green-400">
                          <Tag className="w-3.5 h-3.5 shrink-0" />
                          {t("Diskon", "Discount:")} {discountLabel} ({discountPct}%)
                        </span>
                        <span className="text-green-700 dark:text-green-400 font-medium">
                          −{formatIDR(discountAmount)}
                        </span>
                      </div>
                    )}

                    {/* Stay subtotal (after discount) */}
                    {discountPct > 0 && (
                      <div className="flex justify-between font-medium">
                        <span className="text-foreground">{t("Tarif menginap", "Stay total")}</span>
                        <span className="text-foreground">{formatIDR(stayTotal)}</span>
                      </div>
                    )}

                    {/* Deposit */}
                    <div className="flex justify-between items-start gap-2">
                      <span className="text-muted-foreground leading-snug">
                        {t("Deposit jaminan", "Security deposit")}
                        <span className="block text-xs text-muted-foreground/70">{t("Dikembalikan setelah check-out & pengecekan unit", "Refunded after check-out & unit inspection")}</span>
                      </span>
                      <span className="shrink-0">{formatIDR(DEPOSIT)}</span>
                    </div>
                  </div>

                  {/* Total */}
                  <div className="flex justify-between pt-2.5 border-t border-border font-bold text-base">
                    <span>{t("Total Pembayaran", "Total Payment")}</span>
                    <span className="text-primary">{formatIDR(total)}</span>
                  </div>

                  {/* Savings callout */}
                  {discountPct > 0 && (
                    <div className="flex items-center gap-2 text-xs bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/40 text-green-700 dark:text-green-400 px-3 py-2 rounded-lg mt-1">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      {t(
                        `Anda menghemat ${formatIDR(discountAmount)} dengan paket ${discountLabel}.`,
                        `You save ${formatIDR(discountAmount)} with the ${discountLabel} package.`
                      )}
                    </div>
                  )}
                </div>

                {/* QRIS */}
                <div className="bg-white dark:bg-card border border-border rounded-2xl p-5 text-center">
                  <div className="text-sm font-semibold mb-2 text-foreground">{t("Scan QRIS untuk Membayar", "Scan the QRIS to Pay")}</div>
                  <div className="text-2xl font-bold text-primary mb-3">{formatIDR(total)}</div>
                  <div className="mx-auto w-52 h-52 rounded-2xl overflow-hidden border border-border mb-3">
                    <img src="/qris.jpg" alt="QRIS Ndalem Pleret" className="w-full h-full object-cover" />
                  </div>
                  <div className="text-xs text-muted-foreground leading-relaxed">
                    {t(
                      "Scan kode QR di atas menggunakan aplikasi perbankan atau e-wallet Anda (GoPay, OVO, Dana, dll.)",
                      "Scan the QR code above with your banking or e-wallet app (GoPay, OVO, Dana, etc.)"
                    )}
                  </div>
                </div>

                {/* Kode pesanan + link halaman order */}
                {bookingResult && (
                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-muted-foreground uppercase tracking-widest">{t("Kode Pesanan", "Booking Code")}</span>
                      <button onClick={copyRef} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors">
                        {copiedRef ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3" />}
                        {copiedRef ? t("Tersalin!", "Copied!") : t("Salin", "Copy")}
                      </button>
                    </div>
                    <div className="text-xl font-bold font-mono text-primary tracking-wider mb-2">{bookingResult.bookingRef}</div>
                    <a
                      href={`/order/${bookingResult.bookingRef}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs text-primary hover:underline font-medium"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {t("Buka & simpan halaman pesananmu →", "Open & save your booking page →")}
                    </a>
                  </div>
                )}

                <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 rounded-2xl p-4 text-sm text-amber-800 dark:text-amber-300 space-y-1">
                  <div className="font-semibold">{t("Langkah selanjutnya:", "Next steps:")}</div>
                  <ol className="list-decimal list-inside space-y-1 text-xs">
                    {t([
                      "Bayar sesuai nominal di atas via QRIS",
                      'Klik "Konfirmasi Pemesanan" di bawah lalu kirim bukti bayar ke WhatsApp',
                      "Booking dikonfirmasi dalam 1×24 jam",
                      "Bookmark halaman pesananmu untuk cek status kapan saja",
                    ], [
                      "Pay the exact amount above via QRIS",
                      'Click "Confirm Booking" below, then send your proof of payment via WhatsApp',
                      "Your booking will be confirmed within 24 hours",
                      "Bookmark your booking page to check its status anytime",
                    ]).map((step) => <li key={step}>{step}</li>)}
                  </ol>
                </div>

                {formError && (
                  <div className="flex items-center gap-2 text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800/50 p-3 rounded-lg">
                    <AlertTriangle className="w-4 h-4 shrink-0" />{formError}
                  </div>
                )}
              </div>
            )}

            {/* ── STEP 4: Confirmation ── */}
            {step === 4 && bookingResult && (
              <div className="p-6 space-y-5">
                <div className="text-center">
                  <div className="w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Check className="w-8 h-8 text-green-600 dark:text-green-400" />
                  </div>
                  <h3 className="text-xl font-bold font-display text-foreground">{t("Pemesanan Diterima!", "Booking Received!")}</h3>
                  <p className="text-muted-foreground text-sm mt-2">{t(
                    "Simpan kode pemesanan Anda dan kirim bukti pembayaran ke WhatsApp kami untuk konfirmasi.",
                    "Save your booking code and send your proof of payment to our WhatsApp for confirmation."
                  )}</p>
                </div>

                {/* Booking Reference */}
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 text-center">
                  <div className="text-xs text-muted-foreground mb-1 uppercase tracking-widest">{t("Kode Pemesanan", "Booking Code")}</div>
                  <div className="text-2xl font-bold font-mono text-primary tracking-wider">{bookingResult.bookingRef}</div>
                  <button onClick={copyRef} className="mt-2 flex items-center gap-1.5 mx-auto text-xs text-muted-foreground hover:text-primary transition-colors">
                    {copiedRef ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3" />}
                    {copiedRef ? t("Tersalin!", "Copied!") : t("Salin kode", "Copy code")}
                  </button>
                </div>

                {/* Summary */}
                <div className="space-y-2 text-sm bg-secondary/30 rounded-xl p-4">
                  {[
                    { label: "Unit",      value: selectedUnit?.name },
                    { label: t("Tamu", "Guest"), value: guestForm.name },
                    { label: "Check-in",  value: checkIn  ? format(checkIn,  "EEEE, dd MMMM yyyy", { locale: dateLocale }) : "" },
                    { label: "Check-out", value: checkOut ? format(checkOut, "EEEE, dd MMMM yyyy", { locale: dateLocale }) : "" },
                    { label: t("Durasi", "Duration"), value: nightsText },
                    ...(discountPct > 0 ? [{ label: t(`Diskon (${discountPct}%)`, `Discount (${discountPct}%)`), value: `−${formatIDR(discountAmount)}`, green: true }] : []),
                    { label: t("Total Bayar", "Total to Pay"), value: formatIDR(total), bold: true },
                  ].map(({ label, value, bold, green }: any) => (
                    <div key={label} className="flex justify-between">
                      <span className="text-muted-foreground">{label}</span>
                      <span className={bold ? "font-bold text-primary" : green ? "font-medium text-green-600 dark:text-green-400" : "font-medium"}>{value}</span>
                    </div>
                  ))}
                </div>

                <a href={buildWhatsApp()} target="_blank" rel="noopener noreferrer" className="block">
                  <Button className="w-full bg-[#25D366] hover:bg-[#128C7E] text-white h-12 rounded-xl font-semibold">
                    <ExternalLink className="w-4 h-4 mr-2" />
                    {t("Kirim Konfirmasi ke WhatsApp", "Send Confirmation via WhatsApp")}
                  </Button>
                </a>

                {/* Link halaman pesanan */}
                {bookingResult && (
                  <a
                    href={`/order/${bookingResult.bookingRef}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full border border-border rounded-xl h-11 text-sm font-medium text-foreground hover:bg-secondary/50 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 text-primary" />
                    {t("Lihat & Simpan Halaman Pesananmu", "View & Save Your Booking Page")}
                  </a>
                )}

                <p className="text-xs text-center text-muted-foreground">
                  {t(
                    "Bukti pembayaran & kode booking akan kami proses dalam 1×24 jam.",
                    "We'll process your proof of payment & booking code within 24 hours."
                  )}
                </p>

                <Button variant="outline" onClick={onClose} className="w-full rounded-xl h-12 font-semibold">
                  {t("Selesai", "Done")}
                </Button>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          {step < 4 && (
            <div className="px-6 py-4 border-t border-border/50 bg-white dark:bg-card flex gap-3">
              {step > 1 && (
                <Button variant="outline" onClick={() => setStep((s) => (s - 1) as Step)} className="flex-1 rounded-xl h-12">
                  <ChevronLeft className="w-4 h-4 mr-1" /> {t("Kembali", "Back")}
                </Button>
              )}
              {step === 1 && (
                <Button onClick={handleStep1Continue} className="flex-1 rounded-xl h-12 font-semibold text-base">
                  {t("Lanjutkan", "Continue")} <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              )}
              {step === 2 && (
                <Button onClick={handleStep2Continue} disabled={isSubmitting} className="flex-1 rounded-xl h-12 font-semibold text-base">
                  {isSubmitting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> {t("Memproses...", "Processing...")}</> : <>{t("Lanjut ke Pembayaran", "Continue to Payment")} <ChevronRight className="w-4 h-4 ml-1" /></>}
                </Button>
              )}
              {step === 3 && (
                <Button onClick={handleConfirmPayment} className="flex-1 rounded-xl h-12 font-semibold text-base">
                  {t("Konfirmasi Pemesanan", "Confirm Booking")}
                </Button>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
