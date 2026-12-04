export type Region = { id: number; name: string; count: number; sort?: number; isActive?: boolean };
export type Country = { id: number; name: string; total: number; regions: Region[]; sort?: number; isActive?: boolean };

export type Load = {
  id: number;
  from: { countryId: number; country: string; regionId: number; region: string };
  to: { countryId: number; country: string; regionId: number | null; region: string | null };
  title: string;
  weightT: number;
  volumeM3: number | null;
  price: number | null;
  currency: string;
  priceNegotiable: boolean;
  paymentType: string | null;
  truckType: string | null;
  loadDate: string;
  expiresDate: string;
  expiresAt: number;
  note: string;
  contactPhone: string | null;
  contactTg: string | null;
  status: 'active' | 'closed' | 'archived';
  stats: { views: number; calls: number; tg: number };
  createdAt: number;
  isActive?: boolean;
  saved?: boolean;
};

export type Me = { id: number; firstName: string | null; username: string | null; hasPhone: boolean; isAdmin: boolean };

export type Subscription = {
  id: number;
  fromRegionId: number;
  fromRegion: string;
  toCountryId: number | null;
  toCountry: string | null;
  truckType: string | null;
  isActive: boolean;
  matching: number;
};

export type AdminUser = {
  id: number;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  phone: string | null;
  isBlocked: boolean;
  blockReason: string | null;
  isAdmin: boolean;
  subscriptions: number;
  createdAt: number;
  lastSeenAt: number;
};

export type Stats = {
  active: number;
  expiringToday: number;
  archived: number;
  users: number;
  usersToday: number;
  blocked: number;
  byCountry: Country[];
};

export type DictKind = 'truck' | 'cargo' | 'payment' | 'currency';
export type DictItem = { id: number; kind?: DictKind; name: string; code: string | null; sort?: number; isActive?: boolean };
export type Settings = { contactPhone: string; contactTg: string; defaultExpireDays: number; channelPostDefault: boolean };
export type Dicts = { truck: DictItem[]; cargo: DictItem[]; payment: DictItem[]; currency: DictItem[]; settings: Settings };

export const DICT_TITLES: Record<DictKind, { title: string; hint: string }> = {
  truck: { title: 'Transport turlari', hint: 'Yuk qo‘shishda, filtr va obunalarda tanlanadi' },
  cargo: { title: 'Yuk nomlari', hint: 'Yuk qo‘shishda tez tanlash uchun takliflar' },
  payment: { title: 'To‘lov turlari', hint: 'Naqd, perechisleniye va h.k.' },
  currency: { title: 'Valyutalar', hint: 'Kod (USD) va belgi ($)' },
};

export type Kpi = { value: number; prev: number };
export type Analytics = {
  days: number;
  from: string;
  to: string;
  kpis: {
    activeNow: number;
    expiringToday: number;
    newLoads: Kpi; closed: Kpi; expired: Kpi;
    views: Kpi; contacts: Kpi; conversion: Kpi;
    newUsers: Kpi; activeUsers: Kpi; saves: Kpi; newSubs: Kpi;
    totalUsers: number; blockedUsers: number; activeSubs: number;
  };
  series: { date: string; newLoads: number; closed: number; expired: number; newUsers: number; views: number; contacts: number; appOpens: number; botOpens: number }[];
  topRoutes: { name: string; loads: number; contacts: number; views: number }[];
  topLoads: { id: number; route: string; title: string; views: number; calls: number; tg: number; contacts: number; conversion: number }[];
  trucks: { name: string; value: number }[];
  cargo: { name: string; value: number }[];
  money: { currency: string; symbol: string; posted: number; postedCount: number; closed: number; closedCount: number; avg: number }[];
  demandSupply: { name: string; subscribers: number; loads: number }[];
  hours: { hour: number; value: number }[];
  channel: { app: number; bot: number };
  contactSplit: { calls: number; tg: number };
  funnel: { name: string; value: number }[];
};
