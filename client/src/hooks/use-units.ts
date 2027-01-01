import { useQuery } from "@tanstack/react-query";

export interface Unit {
  id: number;
  name: string;
  slug: string;
  description: string;
  pricePerNight: number;
  maxGuests: number;
  bedrooms: number;
  isActive: boolean;
  /** Tanggal terakhir sewa jangka panjang yang sedang berjalan, null bila tidak dikontrak */
  leasedUntil: string | null;
}

export function useUnits() {
  return useQuery<Unit[]>({
    queryKey: ["units"],
    queryFn: async () => {
      const res = await fetch("/api/units");
      if (!res.ok) throw new Error("Failed to fetch units");
      return res.json();
    },
    // Harga bisa diubah admin kapan saja — jangan simpan lama di browser tamu.
    staleTime: 1000 * 30,
    refetchOnWindowFocus: true,
  });
}

// Harga "mulai dari" = unit termurah yang sedang tidak dikontrak. undefined selama harga belum termuat;
// jangan diganti angka cadangan, nanti tamu melihat harga yang salah.
export function useStartingPrice(): number | undefined {
  const { data: units = [] } = useUnits();
  const open = units.filter((u) => !u.leasedUntil);
  const pool = open.length > 0 ? open : units;
  return pool.length > 0 ? Math.min(...pool.map((u) => u.pricePerNight)) : undefined;
}
