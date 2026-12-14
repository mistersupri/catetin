import {
  Baby, Banknote, Briefcase, Building2, Car, ChartPie, Clapperboard, Coins, GraduationCap, Gem, Gift, HeartPulse, House, Landmark,
  type LucideIcon, Moon, Package, Plane, Receipt, Shield, ShoppingBag, Smartphone, Store, Tag, Target, TrendingUp, Users,
  Umbrella, Shirt, Ellipsis, Utensils, Wallet,
} from 'lucide-react';

/** Lucide icon names stored by the API (categories, goals) -> components. Each is picked for what it depicts. */
const BY_NAME: Record<string, LucideIcon> = {
  utensils: Utensils, // food & drink
  'shopping-bag': ShoppingBag, // shopping
  car: Car, // transport
  receipt: Receipt, // bills
  house: House, // home
  'heart-pulse': HeartPulse, // health
  'graduation-cap': GraduationCap, // education
  clapperboard: Clapperboard, // entertainment
  users: Users, // family
  package: Package, // other expenses
  briefcase: Briefcase, // salary
  gift: Gift, // bonus
  store: Store, // business
  'trending-up': TrendingUp, // investment
  wallet: Wallet, // other income
  target: Target,
  plane: Plane,
  gem: Gem,
  moon: Moon,
  shield: Shield,
  smartphone: Smartphone,
  baby: Baby,
  umbrella: Umbrella,
  shirt: Shirt,
  ellipsis: Ellipsis,
};

export const iconByName = (name?: string | null): LucideIcon => (name && BY_NAME[name]) || Tag;

/** Choices offered when creating a goal. */
export const GOAL_ICONS: Array<{ name: string; label: string }> = [
  { name: 'target', label: 'Tujuan umum' },
  { name: 'shield', label: 'Dana darurat' },
  { name: 'house', label: 'Rumah' },
  { name: 'car', label: 'Kendaraan' },
  { name: 'plane', label: 'Liburan' },
  { name: 'graduation-cap', label: 'Pendidikan' },
  { name: 'gem', label: 'Pernikahan' },
  { name: 'moon', label: 'Ibadah' },
  { name: 'smartphone', label: 'Gadget' },
  { name: 'baby', label: 'Anak' },
];

export const WALLET_ICON: Record<string, LucideIcon> = { cash: Banknote, bank: Landmark, ewallet: Smartphone, other: Wallet };
export const ASSET_ICON: Record<string, LucideIcon> = { gold: Coins, stock: TrendingUp, mutual_fund: ChartPie, sbn: Landmark, fr: Landmark, bond: Building2 };
