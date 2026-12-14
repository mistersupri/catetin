/** Starting points for a new savings goal. Names and amounts are suggestions the user can change in the next step. */
export interface GoalTemplate { name: string; target: number; months: number | null }
export interface GoalCategory { key: string; label: string; icon: string; templates: GoalTemplate[] }

const jt = (n: number) => Math.round(n * 1_000_000);

export const GOAL_CATEGORIES: GoalCategory[] = [
  { key: 'darurat', label: 'Dana Darurat', icon: 'shield', templates: [
    { name: 'Dana Darurat Rp10jt', target: jt(10), months: 24 }, { name: 'Dana Darurat Rp20jt', target: jt(20), months: 24 },
    { name: 'Dana Darurat Rp50jt', target: jt(50), months: 24 }, { name: 'Dana Darurat Rp100jt', target: jt(100), months: 24 } ] },
  { key: 'pensiun', label: 'Dana Pensiun', icon: 'umbrella', templates: [
    { name: 'Dana Pensiun Rp100jt', target: jt(100), months: 360 }, { name: 'Dana Pensiun Rp200jt', target: jt(200), months: 360 },
    { name: 'Dana Pensiun Rp500jt', target: jt(500), months: 360 } ] },
  { key: 'pernikahan', label: 'Pernikahan', icon: 'gem', templates: [{ name: 'Menikah', target: jt(80), months: null }] },
  { key: 'rumah', label: 'Rumah', icon: 'house', templates: [
    { name: 'DP Rumah Rp100jt', target: jt(100), months: null }, { name: 'DP Rumah Rp300jt', target: jt(300), months: null },
    { name: 'Rumah Rp500jt', target: jt(500), months: null }, { name: 'Sofa', target: jt(3.5), months: null } ] },
  { key: 'kendaraan', label: 'Kendaraan', icon: 'car', templates: [
    { name: 'DP Mobil', target: jt(35), months: 12 }, { name: 'Mobil SUV', target: jt(300), months: 24 },
    { name: 'Motor', target: jt(25), months: 12 }, { name: 'Premi Asuransi Mobil', target: jt(4), months: 12 } ] },
  { key: 'gadget', label: 'Elektronik & Gadget', icon: 'smartphone', templates: [
    { name: 'Ponsel baru', target: jt(8), months: 6 }, { name: 'Laptop', target: jt(12), months: 12 } ] },
  { key: 'liburan', label: 'Liburan', icon: 'plane', templates: [
    { name: 'Liburan ke Bali', target: jt(3), months: 12 }, { name: 'Liburan ke Singapura', target: jt(5), months: 12 },
    { name: 'Liburan ke Jepang', target: jt(15), months: 24 } ] },
  { key: 'pendidikan', label: 'Pendidikan', icon: 'graduation-cap', templates: [
    { name: 'Daycare', target: jt(4), months: null }, { name: 'TK', target: jt(8), months: null },
    { name: 'SD', target: jt(15), months: null }, { name: 'Kuliah', target: jt(50), months: null } ] },
  { key: 'fashion', label: 'Fashion', icon: 'shirt', templates: [{ name: 'Tas', target: jt(1), months: null }, { name: 'Sepatu', target: jt(1), months: null }] },
  { key: 'kesehatan', label: 'Kesehatan', icon: 'heart-pulse', templates: [
    { name: 'Premi Asuransi Kesehatan', target: jt(20), months: 12 }, { name: 'Medical Check Up', target: jt(3), months: 6 } ] },
  { key: 'ibadah', label: 'Ibadah', icon: 'moon', templates: [
    { name: 'Qurban Kambing', target: jt(3), months: 12 }, { name: 'Qurban Sapi', target: jt(17), months: 12 },
    { name: 'Pendaftaran Haji', target: jt(25), months: null }, { name: 'Umrah', target: jt(30), months: null } ] },
  { key: 'lainnya', label: 'Lainnya', icon: 'ellipsis', templates: [] },
];

/** Whole Rupiah to set aside each month to reach `target` in `months` (rounded up). */
export const monthlyNeed = (target: number, months: number): number => Math.ceil(target / Math.max(1, months));

/** The month a goal ends if it starts today, as `YYYY-MM-DD` (same day-of-month, clamped). */
export function dateAfterMonths(months: number, from = new Date()): string {
  const total = from.getFullYear() * 12 + from.getMonth() + months;
  const y = Math.floor(total / 12), m = total % 12;
  const last = new Date(y, m + 1, 0).getDate();
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(Math.min(from.getDate(), last)).padStart(2, '0')}`;
}

/** "6 bln", "1 thn", "2 thn 6 bln". */
export const durationLabel = (months: number): string => {
  const y = Math.floor(months / 12), m = months % 12;
  return [y && `${y} thn`, m && `${m} bln`].filter(Boolean).join(' ') || '0 bln';
};
