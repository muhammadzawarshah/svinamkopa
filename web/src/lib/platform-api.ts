'use client';

import type { BudgetOverview, WeddingPayment, WeddingPaymentInput } from './organizer-budgets';
import type { BusinessReport, DashboardKind } from './business-dashboard';
import type { WorkspaceColors } from './workspace-theme';
import type { StaffJobRole } from './staff-job-roles';
import { API_URL } from './config';
import {
  clearPlatformSession,
  readPlatformToken,
  type PlatformOrganization,
  type PlatformTenant,
  type PlatformUser,
} from './platform-session';

export type PlanKey = 'memories' | 'website' | 'complete';
export type BillingCycle = 'monthly' | 'yearly' | 'lifetime';
export type PaymentProvider = 'stripe' | 'paypal';

export type Plan = {
  id: string;
  key: PlanKey;
  name: string;
  tagline: string | null;
  description: string | null;
  highlights: string[] | null;
  priceMonthly: number;
  priceYearly: number;
  priceLifetime: number;
  currency: string;
  featured: boolean;
  active: boolean;
  sortOrder: number;
  storageLimitBytes?: number | null;
  trialStorageLimitBytes?: number | null;
  trialDays?: number;
  eventLimit?: null;
  features: Array<'memories' | 'website'>;
};

export type Entitlement = {
  planKey: PlanKey | null;
  status: string;
  billingCycle: BillingCycle | null;
  features: Array<'memories' | 'website'>;
  isTrial: boolean;
  expiresAt: string | null;
  daysRemaining: number | null;
};

export type DashboardAccess = {
  locked: boolean;
  showWelcome: boolean;
  isTrial: boolean;
  hasPaidPackage: boolean;
  trialDays: number;
  expiresAt: string | null;
  daysRemaining: number | null;
  hoursRemaining: number | null;
  packageHref: string;
  canPurchase: boolean;
};

export type NotificationAudience = 'all' | 'couples' | 'organizers' | 'email';

/** One announcement the super-admin sent, with how many recipients opened it. */
export type NotificationBatch = {
  id: string;
  title: string;
  body: string;
  audience: string;
  recipientCount: number;
  readCount: number;
  createdAt: string;
};

/** What a purchase costs today, in minor units, after credit for a running package. */
export type DeveloperOverview = {
  checkedAt: string; api: { status: 'online' };
  database: { status: 'connected' | 'unavailable'; latencyMs: number | null };
  monitoringAvailable: boolean;
  runtime: { environment: string; nodeVersion: string; uptimeSeconds: number; memoryMb: number };
  services: Array<{ key: string; name: string; configured: boolean }>;
  metrics: { users: number; weddings: number; organizers: number; failedSignIns24h: number } | null;
  credits: { balance: number; purchased: number; used: number; pendingPurchases: number; unpricedPackages: number } | null;
  organizations: Array<{ id: string; name: string; status: string; balance: number }>;
  activity: Array<{ id: string; success: boolean; createdAt: string; role: string | null }>;
};
export type OrganizerPackage = {
  id: string; key: string; name: string; tagline: string; credits: number;
  price: number | null; currency: string; active: boolean; featured: boolean; sortOrder: number;
  /** Price for a year, billed yearly; null when the package is monthly only. */
  yearlyPrice?: number | null;
  /** Unlimited weddings while the plan is live. */
  unlimited?: boolean;
  /** Share of the organiser's couples' payments taken off the next monthly fee. */
  referralPercent?: number;
};
export type OrganizerCreditPurchase = {
  id: string; packageName: string; credits: number; amount: number; currency: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded' | 'cancelled'; createdAt: string; kind?: 'subscription' | 'one_off';
};
/** Progress towards the organiser's next monthly-fee discount tier. */
export type OrganizerDiscountProgress = {
  paidWeddings: number; rate: number; percent: number;
  next: { minPaidWeddings: number; discountPercent: number; remaining: number } | null;
};
export type OrganizerSubscription = {
  current: {
    id: string; packageId: string; packageName: string; credits: number; amount: number; currency: string;
    status: 'active' | 'past_due' | 'cancelled'; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null; createdAt: string;
    unlimited?: boolean;
    cycle?: 'monthly' | 'yearly';
  } | null;
  discount: OrganizerDiscountProgress;
  /** Referral share (Agency): earned towards the next monthly fee, in cents. */
  referral?: { percent: number; pending: number; earned: number; currency: string };
  invoices: Array<{ id: string; credits: number; listAmount: number; amountPaid: number; discountPercent: number; referralCredit?: number; currency: string; periodEnd: string | null; status: 'paid' | 'refunded'; createdAt: string }>;
};
export type PartnerDiscountSettings = {
  coupleDiscountPercent: number;
  tiers: Array<{ id?: string; minPaidWeddings: number; discountPercent: number }>;
};
export type PartnerSummary = {
  balance: number; initialCredits: number; referrals: number; creditsUsed: number; canCreateWedding: boolean;
  /** True while an unlimited plan (Studio, Agency) is live: weddings spend no credits. */
  unlimited?: boolean;
  /** Weddings this organiser has created (credit-based and unlimited). */
  weddings?: number;
  history: Array<{ id: string; amount: number; reason: 'initial' | 'wedding' | 'referral' | 'refund' | 'purchase' | 'purchase_refund' | 'admin_adjustment' | 'subscription' | 'subscription_refund'; tenantId: string | null; note?: string | null; actorUserId?: string | null; createdAt: string }>;
};
export type Quote = { price: number; credit: number; amount: number; currency: string; discount?: number; discountPercent?: number };

export type Payment = {
  id: string;
  provider: PaymentProvider;
  providerRef: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  planKey: PlanKey;
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
  payerEmail: string | null;
  paidAt: string | null;
  createdAt: string;
  tenant?: { id: string; name: string; slug: string } | null;
  /** Organiser-referral discount on this sale (minor units). */
  discountAmount?: number;
  /** The organiser the sale is attributed to (admin list only). */
  organization?: { id: string; name: string } | null;
};

export type Account = {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  createdAt: string;
  weddingDate: string | null;
  /** The organiser business running this wedding; null for a direct signup. */
  organization: { id: string; name: string } | null;
  owner: { id: string; email: string; fullName: string; lastLoginAt: string | null } | null;
  plan: {
    key: PlanKey;
    billingCycle: BillingCycle;
    status: string;
    isTrial: boolean;
    expiresAt: string | null;
    amount: number;
    currency: string;
  } | null;
  memories: number;
};

export type LoginEvent = {
  id: string;
  email: string;
  tenantId: string | null;
  success: boolean;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
};

export type PlatformOverview = {
  accounts: number;
  users: number;
  /** Organiser businesses, as distinct from individual weddings. */
  organizers: number;
  activeSubscriptions: number;
  trials: number;
  newAccountsLast30Days: number;
  paidPayments: number;
  revenueByCurrency: Record<string, number>;
  revenueLast30Days: number;
  byPlan: Partial<Record<PlanKey, number>>;
};

/** One page of rows plus the total, so a table can say "showing 25 of 340". */
export type Page<T> = { rows: T[]; total: number };

export type SessionResult = {
  accessToken: string;
  user: PlatformUser;
  tenant: PlatformTenant | null;
  organization?: PlatformOrganization | null;
};

/**
 * What sign-up, sign-in and forgot-password answer with: a code was emailed,
 * and this challenge plus that code are exchanged for a session.
 */
export type CodeChallenge = {
  otpRequired: true;
  purpose: 'signup' | 'login' | 'reset';
  challenge: string;
  /** The inbox the code went to, partly hidden ("ab***@gmx.co.uk"). */
  email: string;
  expiresInMinutes: number;
  resendInSeconds: number;
  rejoined?: boolean;
  welcomeBackMessage?: string;
};

/** Which of the two signup shapes the form is asking for. */
export type AccountType = 'couple' | 'organizer';

/** What a client may edit on the wedding site their organiser built. */
export type AccessLevel = 'full' | 'sections' | 'view';

/** Admin panels an organiser can hand to a client one at a time. */
export const ADMIN_SECTIONS = [
  { key: 'settings', label: 'Wedding details' },
  { key: 'events', label: 'Events & schedule' },
  { key: 'family', label: 'Family' },
  { key: 'gallery', label: 'Gallery' },
  { key: 'guest-uploads', label: 'Guest uploads' },
  { key: 'carousel', label: 'Carousel' },
  { key: 'payments', label: 'Gifts & payments' },
  { key: 'faqs', label: 'FAQs' },
  { key: 'notes', label: 'AI notes' },
] as const;

/** Which parts of a wedding site have real content in them yet. */
export type WeddingSetup = {
  ready: number;
  total: number;
  sections: Array<{ key: string; label: string; ready: boolean }>;
};

/** One wedding as an organiser sees it in their list. */
export type Wedding = {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  clientEmail: string | null;
  weddingDate: string | null;
  createdAt: string;
  guestCode: string | null;
  /** How much of the site has real content in it yet. */
  setup: WeddingSetup | null;
  plan: {
    key: PlanKey;
    billingCycle: BillingCycle;
    status: string;
    isTrial: boolean;
    expiresAt: string | null;
    amount: number;
    currency: string;
  } | null;
  client: {
    userId: string;
    email: string | null;
    fullName: string | null;
    access: AccessLevel;
    permissions: string[] | null;
  } | null;
  memberCount: number;
};

export type WeddingMember = {
  userId: string;
  email: string | null;
  fullName: string | null;
  role: 'client_owner' | 'client_member' | 'organizer_staff';
  access: AccessLevel;
  permissions: string[] | null;
  lastLoginAt: string | null;
};

export type WeddingDetail = {
  wedding: Omit<Wedding, 'guestCode' | 'plan' | 'client' | 'memberCount'>;
  guestCode: string | null;
  entitlement: Entitlement;
  setup: WeddingSetup;
  canManageBilling: boolean;
  permissions: string[] | null;
  members: WeddingMember[];
  invites: Array<{
    id: string;
    email: string;
    role: string;
    access: AccessLevel;
    expiresAt: string;
    createdAt: string;
  }>;
  subscriptions: Array<{ id: string; planKey: PlanKey; status: string; createdAt: string }>;
};

export type InvitePreview = {
  /** A couple being handed their wedding, or somebody joining the business. */
  kind: 'client' | 'staff';
  jobRole?: StaffJobRole;
  email: string;
  weddingName: string | null;
  organizerName: string | null;
  organizerLogo?: string | null;
  access: AccessLevel;
  expiresAt: string;
};

/** Someone on an organiser's team, with the weddings they were put on. */
export type StaffMember = {
  id: string;
  email: string;
  fullName: string;
  role: 'organizer_owner' | 'organizer_staff';
  jobRole: StaffJobRole;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  weddings: Array<{ id: string; name: string; access: AccessLevel }>;
};

export type TeamChatMessage = {
  id: string; senderId: string; recipientId: string; body: string; createdAt: string; readAt: string | null;
};
export type TeamChatContact = {
  id: string; fullName: string; email: string; role: 'organizer_owner' | 'organizer_staff' | 'platform_super_admin' | 'platform_support'; jobRole: StaffJobRole;
  organizationId?: string | null; organizationName?: string | null; pinned?: boolean;
  unreadCount: number; lastMessage: Pick<TeamChatMessage, 'id' | 'body' | 'createdAt' | 'senderId' | 'readAt'> | null;
};
export type TaskWedding = { id: string; name: string };
export type InboxNotification = { id: string; tenantId: string | null; type: string; title: string; body: string; createdAt: string; readAt: string | null };
export type OrganizerMeeting = {id:string;email:string;title:string;startsAt:string;timeZone:string;language:'en'|'lv';status:string;reminderSentAt:string|null;confirmationSentAt:string|null;confirmationRequired:boolean;confirmationAttempts:number;attempts:number;createdAt:string};
export type MeetingInput = {requestId:string;email:string;title?:string;startsAt:string;timeZone:string;language:'en'|'lv'};
export type TeamTask = { dueAt: string | null; overdueNotifiedAt: string | null; tenantId: string | null; weddingName: string | null; id: string; groupId?: string | null; organizerId: string; assigneeId: string; title: string; createdAt: string; completedAt: string | null; completedByUserId?: string | null; completedByName?: string | null };
export type TeamChatHistory = { messages: TeamChatMessage[]; hasMore: boolean };
export type TeamChatGroupMember = {
  id: string; fullName: string; email: string; role: 'organizer_owner' | 'organizer_staff'; jobRole: StaffJobRole;
};
export type TeamChatGroupMessage = {
  id: string; groupId: string; senderId: string; senderName: string; senderRole: string; body: string; createdAt: string;
};
export type TeamChatGroup = {
  id: string;
  name: string;
  organizerId: string;
  createdAt: string;
  members: TeamChatGroupMember[];
  memberCount: number;
  unreadCount: number;
  lastMessage: { id: string; body: string; createdAt: string; senderId: string; senderName: string } | null;
};
export type TeamChatGroupHistory = { messages: TeamChatGroupMessage[]; hasMore: boolean };

export type Team = {
  members: StaffMember[];
  invites: Array<{ id: string; email: string; jobRole: StaffJobRole; expiresAt: string; createdAt: string }>;
  availableWeddings?: Array<{ id: string; name: string }>;
};

/** An organiser business, as the platform owner sees it. */
export type OrganizerAccount = {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  billingEmail: string | null;
  createdAt: string;
  owner: { id: string; email: string; fullName: string; lastLoginAt: string | null } | null;
  teamSize: number;
  weddings: number;
  activeWeddings: number;
  revenueByCurrency: Record<string, number>;
  /** What this organiser earns per package sale, as a percentage. */
  commissionPercent: number;
  /** Earned on paid sales so far, per currency. A running total: the platform
   *  keeps no record of payouts, so nothing here is ever marked settled. */
  commissionByCurrency: Record<string, number>;
  /** Weddings this organiser created whose couple bought a package. */
  paidWeddings: number;
  /** Couple discount override in percent; null = platform default. */
  coupleDiscountPercent: number | null;
  plan: { packageName: string; amount: number; currency: string; status: string; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null; unlimited?: boolean; credits?: number; cycle?: 'monthly' | 'yearly' } | null;
};

export type OrganizerDetail = {
  organization: OrganizerAccount;
  commission: { percent: number; earnedByCurrency: Record<string, number> };
  team: Array<{ id: string; email: string; fullName: string; role: string; active: boolean; lastLoginAt: string | null }>;
  weddings: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    weddingDate: string | null;
    createdAt: string;
    plan: { key: PlanKey; status: string; isTrial: boolean } | null;
    clientEmail: string | null;
    /** What the couple has paid; null until they buy a package. */
    payments: { byCurrency: Record<string, number>; discountByCurrency: Record<string, number>; firstPaidAt: string } | null;
  }>;
  paidWeddings: number;
  discounts: {
    organizerDiscount: OrganizerDiscountProgress;
    coupleDiscount: { percent: number; override: number | null; defaultPercent: number };
  };
  subscription: OrganizerSubscription;
};

/**
 * One fetch wrapper for every platform call. A 401 clears the stored session
 * on the spot, so a revoked token cannot leave the UI in a half-signed-in
 * state where every subsequent action fails with an unexplained error.
 */
/** Drops empty values so the URL carries only what was actually asked for. */
function query(options: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined && value !== '' && value !== false) params.set(key, String(value));
  }
  return params.toString();
}

/**
 * `me()` is asked for by several components that mount together (the shell, the
 * navigation guard, the page itself). They share one request, and its answer for
 * a moment after, instead of each sending their own: a single page load used to
 * send /auth/me up to 15 times and run into the API's rate limit. Any write
 * clears it, so nothing reads a session from before a change it just made.
 */
type MeResult = Awaited<ReturnType<typeof fetchMe>>;
const ME_REUSE_MS = 1500;
let meCache: { token: string | null; settledAt: number | null; promise: Promise<MeResult> } | null = null;
function fetchMe() {
  return request<{
    user: PlatformUser;
    tenant: PlatformTenant | null;
    entitlement: Entitlement | null;
    dashboardAccess?: DashboardAccess;
    guestCode: string | null;
    organization: PlatformOrganization | null;
    /** How this account reaches `tenant`, and what it may edit there. */
    membership: { role: string; permissions: string[] | null } | null;
    weddingCount: number;
  }>('/platform/auth/me');
}
function sharedMe(): Promise<MeResult> {
  const token = readPlatformToken();
  const cached = meCache;
  if (cached && cached.token === token && (cached.settledAt === null || Date.now() - cached.settledAt < ME_REUSE_MS)) return cached.promise;
  const promise = fetchMe();
  const entry: NonNullable<typeof meCache> = { token, settledAt: null, promise };
  meCache = entry;
  promise.then(
    () => { if (meCache === entry) entry.settledAt = Date.now(); },
    () => { if (meCache === entry) meCache = null; },
  );
  return promise;
}

async function request<T>(path: string, init?: RequestInit & { auth?: boolean }): Promise<T> {
  // A write may change what /auth/me returns (profile, trial, package), so stop reusing it.
  if (init?.method && init.method.toUpperCase() !== 'GET') meCache = null;
  const token = init?.auth === false ? null : readPlatformToken();
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    if (response.status === 401) clearPlatformSession();
    const detail = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
    const message = Array.isArray(detail?.message) ? detail?.message[0] : detail?.message;
    throw new Error(message ?? 'Something went wrong. Please try again.');
  }
  // 204s (there are none today, but a delete could become one) have no body.
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

export type StorageSummary = { usedBytes:number; reservedBytes:number; limitBytes:number|null; remainingBytes:number|null; configured:boolean; canDownload:boolean; trialDays:number; eventLimit:null };
export type WeddingDateAlert = { id:string; tenantId:string; weddingName:string; oldDate:string; newDate:string; createdAt:string; readAt:string|null };
export type TranslationEntry = { hash:string; lang:'en'|'lv'; source:string; translated:string; origin:'ai'|'admin'; updatedBy:string|null; createdAt:string; updatedAt:string };
export type TranslationPage = { rows:TranslationEntry[]; total:number; page:number; pageSize:number; corrected:number };
export type LandingCopyChange = string | null;
export const platformApi = {
  landingCopy: () => request<{ en: Record<string, string>; lv: Record<string, string> }>('/platform/landing-copy', { auth: false, cache: 'no-store' }),
  saveLandingCopy: (lang: 'en'|'lv', changes: Record<string, LandingCopyChange>) => request<{ en: Record<string, string>; lv: Record<string, string> }>(`/platform/landing-copy/${lang}`, { method: 'PUT', body: JSON.stringify({ changes }) }),
  translations: (filters: { lang: 'en'|'lv'; search?: string; origin?: 'ai'|'admin'|''; page?: number }, signal?: AbortSignal) => request<TranslationPage>(`/translation/admin/entries?${query({ lang: filters.lang, search: filters.search, origin: filters.origin, page: filters.page, pageSize: 50 })}`, { signal, cache: 'no-store' }),
  correctTranslation: (lang: 'en'|'lv', source: string, translated: string) => request<TranslationEntry>('/translation/admin/entries', { method: 'POST', body: JSON.stringify({ lang, source, translated }) }),
  updateTranslation: (hash: string, translated: string) => request<TranslationEntry>(`/translation/admin/entries/${hash}`, { method: 'PATCH', body: JSON.stringify({ translated }) }),
  retranslate: (hash: string) => request<TranslationEntry>(`/translation/admin/entries/${hash}/retranslate`, { method: 'POST' }),
  deleteTranslation: (hash: string) => request<{ ok: true }>(`/translation/admin/entries/${hash}`, { method: 'DELETE' }),
  businessDashboard: (kind: DashboardKind, filters: { from: string; to: string; currency: string }, signal?: AbortSignal) => request<BusinessReport>(`/platform/admin/dashboards/${kind}?${new URLSearchParams(filters)}`, { signal, cache: 'no-store' }),
  workspaceTheme: (signal?: AbortSignal) => request<{ colors: WorkspaceColors | null }>('/platform/workspace-theme', { signal, cache: 'no-store' }),
  saveWorkspaceTheme: (colors: WorkspaceColors) => request<{ colors: WorkspaceColors }>('/platform/workspace-theme', { method: 'PATCH', body: JSON.stringify({ colors }) }),
  resetWorkspaceTheme: () => request<{ colors: null }>('/platform/workspace-theme', { method: 'DELETE' }),
  storage: (tenantId:string) => request<StorageSummary>(`/platform/customer-data/${encodeURIComponent(tenantId)}`),
  downloadWedding: async (tenantId:string) => {
    const result=await request<{path:string}>(`/platform/customer-data/${encodeURIComponent(tenantId)}/download-link`,{method:'POST'});
    const link=document.createElement('a');link.href=API_URL+result.path;link.rel='noreferrer';link.referrerPolicy='no-referrer';document.body.appendChild(link);link.click();link.remove();
  },
  weddingDateAlerts: () => request<{rows:WeddingDateAlert[];unread:number}>('/platform/customer-data/admin/alerts'),
  readWeddingDateAlert: (id:string) => request<WeddingDateAlert>(`/platform/customer-data/admin/alerts/${encodeURIComponent(id)}/read`,{method:'PATCH'}),
  // --- public ---------------------------------------------------------------
  plans: () => request<Plan[]>('/plans', { auth: false }),
  paymentProviders: () => request<{ stripe: boolean; paypal: boolean }>('/billing/providers', { auth: false }),

  // --- account --------------------------------------------------------------
  signup: (body: {
    fullName: string;
    email: string;
    password: string;
    workspaceName?: string;
    accountType?: AccountType;
    organizationName?: string;
  }) =>
    request<CodeChallenge>('/platform/auth/signup', { method: 'POST', body: JSON.stringify(body), auth: false }),
  login: (body: { email: string; password: string }) =>
    request<CodeChallenge | SessionResult>('/platform/auth/login', { method: 'POST', body: JSON.stringify(body), auth: false }),
  /** The second step of sign-up and sign-in: the emailed code for a session. */
  verifyCode: (challenge: string, code: string) =>
    request<SessionResult>('/platform/auth/verify-code', {
      method: 'POST',
      body: JSON.stringify({ challenge, code }),
      auth: false,
    }),
  resendCode: (challenge: string) =>
    request<{ sent: true; resendInSeconds: number }>('/platform/auth/resend-code', {
      method: 'POST',
      body: JSON.stringify({ challenge }),
      auth: false,
    }),
  me: sharedMe,
  markTrialWelcomeSeen: () =>
    request<{ seen: true; trialWelcomeSeenAt: string }>('/platform/auth/trial-welcome-seen', {
      method: 'POST',
    }),
  forgotPassword: (email: string) =>
    request<CodeChallenge>('/platform/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
      auth: false,
    }),
  /** The emailed reset code plus the new password: sets it and signs in. */
  resetPasswordWithCode: (challenge: string, code: string, password: string) =>
    request<SessionResult>('/platform/auth/reset-password-code', {
      method: 'POST',
      body: JSON.stringify({ challenge, code, password }),
      auth: false,
    }),
  checkResetToken: (token: string) =>
    request<{ email: string; expiresAt: string }>(
      `/platform/auth/reset-password/${encodeURIComponent(token)}`,
      { auth: false },
    ),
  resetPassword: (token: string, password: string) =>
    request<SessionResult>(`/platform/auth/reset-password/${encodeURIComponent(token)}`, {
      method: 'POST',
      body: JSON.stringify({ password }),
      auth: false,
    }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ accessToken: string; user: PlatformUser }>('/platform/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // --- billing --------------------------------------------------------------
  checkout: (body: { planKey: PlanKey; billingCycle: BillingCycle; provider: PaymentProvider; tenantId?: string }) =>
    request<{ subscriptionId: string; provider: PaymentProvider; redirectUrl: string; amount: number; currency: string }>(
      '/billing/checkout',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  quote: (planKey: PlanKey, billingCycle: BillingCycle, tenantId?: string) =>
    request<Quote>(
      `/billing/quote?${new URLSearchParams({ planKey, billingCycle, ...(tenantId ? { tenantId } : {}) })}`,
    ),
  capturePayPal: (orderId: string, tenantId?: string) =>
    request<Entitlement>('/billing/paypal/capture', { method: 'POST', body: JSON.stringify({ orderId, tenantId }) }),
  confirmCheckout: (subscriptionId: string, tenantId?: string) =>
    request<{ status: string; planKey: PlanKey; billingCycle: BillingCycle; entitlement: Entitlement }>(
      '/billing/confirm',
      { method: 'POST', body: JSON.stringify({ subscriptionId, tenantId }) },
    ),
  confirmCheckoutPublic: (subscriptionId: string, orderId?: string) =>
    request<{ status: string; planKey: PlanKey; billingCycle: BillingCycle }>(
      '/billing/confirm-return',
      { method: 'POST', body: JSON.stringify({ subscriptionId, orderId }), auth: false },
    ),
  notifications: (signal?: AbortSignal) => request<{ items: InboxNotification[]; unread: number }>('/platform/notifications', { signal }),
  readNotification: (id: string) => request('/platform/notifications/' + encodeURIComponent(id) + '/read', { method: 'POST' }),
  readAllNotifications: () => request('/platform/notifications/read-all', { method: 'POST' }),
  budgets: () => request<BudgetOverview>('/platform/organizer-budgets',{cache:'no-store'}),
  saveWeddingBudget: (id:string,body:{total:number;version:number}) => request(`/platform/organizer-budgets/${encodeURIComponent(id)}`,{method:'PUT',body:JSON.stringify(body)}),
  weddingPayments: (id:string) => request<WeddingPayment[]>(`/platform/organizer-budgets/${encodeURIComponent(id)}/payments`,{cache:'no-store'}),
  addWeddingPayment: (id:string,body:WeddingPaymentInput) => request<{id:string}>(`/platform/organizer-budgets/${encodeURIComponent(id)}/payments`,{method:'POST',body:JSON.stringify(body)}),
  voidWeddingPayment: (id:string,paymentId:string) => request(`/platform/organizer-budgets/${encodeURIComponent(id)}/payments/${encodeURIComponent(paymentId)}/void`,{method:'POST'}),
  meetings: () => request<{meetings:OrganizerMeeting[];emailConfigured:boolean}>('/platform/meetings'),
  createMeeting: (body:MeetingInput) => request<OrganizerMeeting>('/platform/meetings',{method:'POST',body:JSON.stringify(body)}),
  cancelMeeting: (id:string) => request<{cancelled:boolean}>(`/platform/meetings/${encodeURIComponent(id)}/cancel`,{method:'POST'}),
  taskWeddings: (signal?: AbortSignal) => request<TaskWedding[]>('/platform/team-chat/task-weddings', { signal }),
  // --- notifications ----------------------------------------------------------
  sendNotification: (body: { title: string; body: string; audience: NotificationAudience; target?: string }) =>
    request<{ batchId: string; recipients: number; pushConfigured: boolean }>('/platform/notifications/admin/send', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  notificationBatches: () =>
    request<{ batches: NotificationBatch[]; pushConfigured: boolean }>('/platform/notifications/admin/batches'),
  myPayments: (tenantId?: string) =>
    request<Payment[]>(`/billing/payments${tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : ''}`),
  cancelSubscription: (tenantId?: string) =>
    request<Entitlement>('/billing/cancel', { method: 'POST', body: JSON.stringify({ tenantId }) }),

  chatTasks: (peerId: string, signal?: AbortSignal) => request<TeamTask[]>(`/platform/team-chat/${encodeURIComponent(peerId)}/tasks`, { signal }),
  createChatTask: (peerId: string, title: string, clientTaskId: string, tenantId: string, dueAt: string) => request<TeamTask>(`/platform/team-chat/${encodeURIComponent(peerId)}/tasks`, { method: 'POST', body: JSON.stringify({ title, clientTaskId, tenantId, dueAt }) }),
  completeChatTask: (peerId: string, taskId: string) => request<TeamTask>(`/platform/team-chat/${encodeURIComponent(peerId)}/tasks/${encodeURIComponent(taskId)}/complete`, { method: 'POST' }),
  chatContacts: (signal?: AbortSignal) => request<TeamChatContact[]>('/platform/team-chat/contacts', { signal }),
  chatUnreadCount: (signal?: AbortSignal) => request<{ totalUnread: number; directUnread: number; groupUnread: number }>('/platform/team-chat/unread-count', { signal }),
  chatGroups: (signal?: AbortSignal) => request<TeamChatGroup[]>('/platform/team-chat/groups', { signal }),
  createChatGroup: (name: string, memberIds: string[]) =>
    request<TeamChatGroup>('/platform/team-chat/groups', { method: 'POST', body: JSON.stringify({ name, memberIds }) }),
  updateChatGroup: (groupId: string, body: { name?: string; memberIds?: string[] }) =>
    request<TeamChatGroup>('/platform/team-chat/groups/' + encodeURIComponent(groupId), { method: 'PATCH', body: JSON.stringify(body) }),
  deleteChatGroup: (groupId: string) =>
    request<{ deleted: true }>('/platform/team-chat/groups/' + encodeURIComponent(groupId), { method: 'DELETE' }),
  chatGroupMessages: (groupId: string, before?: string, signal?: AbortSignal) =>
    request<TeamChatGroupHistory>('/platform/team-chat/groups/' + encodeURIComponent(groupId) + '/messages' + (before ? '?before=' + encodeURIComponent(before) : ''), { signal }),
  sendChatGroupMessage: (groupId: string, body: string, clientMessageId: string) =>
    request<TeamChatGroupMessage>('/platform/team-chat/groups/' + encodeURIComponent(groupId) + '/messages', { method: 'POST', body: JSON.stringify({ body, clientMessageId }) }),
  readChatGroupMessages: (groupId: string, throughId: string, signal?: AbortSignal) =>
    request<{ read: true }>('/platform/team-chat/groups/' + encodeURIComponent(groupId) + '/read', { method: 'POST', body: JSON.stringify({ throughId }), signal }),
  chatGroupTasks: (groupId: string, signal?: AbortSignal) => request<TeamTask[]>('/platform/team-chat/groups/' + encodeURIComponent(groupId) + '/tasks', { signal }),
  createChatGroupTask: (groupId: string, title: string, clientTaskId: string, tenantId: string, dueAt: string) => request<TeamTask>('/platform/team-chat/groups/' + encodeURIComponent(groupId) + '/tasks', { method: 'POST', body: JSON.stringify({ title, clientTaskId, tenantId, dueAt }) }),
  completeChatGroupTask: (groupId: string, taskId: string) => request<TeamTask>('/platform/team-chat/groups/' + encodeURIComponent(groupId) + '/tasks/' + encodeURIComponent(taskId) + '/complete', { method: 'POST' }),
  chatMessages: (peerId: string, before?: string, signal?: AbortSignal) =>
    request<TeamChatHistory>(`/platform/team-chat/${encodeURIComponent(peerId)}/messages${before ? `?before=${encodeURIComponent(before)}` : ''}`, { signal }),
  sendChatMessage: (peerId: string, body: string, clientMessageId: string) =>
    request<TeamChatMessage>(`/platform/team-chat/${encodeURIComponent(peerId)}/messages`, { method: 'POST', body: JSON.stringify({ body, clientMessageId }) }),
  readChatMessages: (peerId: string, throughId: string, signal?: AbortSignal) =>
    request<{ read: true }>(`/platform/team-chat/${encodeURIComponent(peerId)}/read`, { method: 'POST', body: JSON.stringify({ throughId }), signal }),

  // --- wedding organiser ----------------------------------------------------
  organizerPackages: () => request<OrganizerPackage[]>('/organizer-packages', { auth: false }),
  adminOrganizerPackages: () => request<OrganizerPackage[]>('/organizer-packages/all'),
  updateOrganizerPackage: (id: string, body: Partial<Pick<OrganizerPackage, 'name' | 'tagline' | 'credits' | 'price' | 'currency' | 'active' | 'featured' | 'unlimited' | 'referralPercent' | 'yearlyPrice'>>) =>
    request<OrganizerPackage>(`/organizer-packages/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  organizerCreditPurchases: () => request<OrganizerCreditPurchase[]>('/organizer-packages/purchases'),
  buyOrganizerCredits: (packageId: string, cycle: 'monthly' | 'yearly' = 'monthly') => request<{ purchaseId: string; redirectUrl: string }>('/organizer-packages/checkout', { method: 'POST', body: JSON.stringify({ packageId, cycle }) }),
  confirmOrganizerCredits: (purchaseId: string) => request<PartnerSummary & { status: string }>('/organizer-packages/confirm', { method: 'POST', body: JSON.stringify({ purchaseId }) }),
  organizerSubscription: () => request<OrganizerSubscription>('/organizer-packages/subscription', { cache: 'no-store' }),
  cancelOrganizerSubscription: () => request<OrganizerSubscription>('/organizer-packages/subscription/cancel', { method: 'POST' }),
  resumeOrganizerSubscription: () => request<OrganizerSubscription>('/organizer-packages/subscription/resume', { method: 'POST' }),
  adminPartnerDiscounts: () => request<PartnerDiscountSettings>('/platform/admin/partner-discounts', { cache: 'no-store' }),
  adminUpdatePartnerDiscounts: (body: PartnerDiscountSettings) =>
    request<PartnerDiscountSettings>('/platform/admin/partner-discounts', { method: 'PATCH', body: JSON.stringify({ coupleDiscountPercent: body.coupleDiscountPercent, tiers: body.tiers.map(({ minPaidWeddings, discountPercent }) => ({ minPaidWeddings, discountPercent })) }) }),
  adminSetCoupleDiscount: (id: string, percent: number | null) =>
    request<unknown>(`/platform/admin/organizations/${id}/couple-discount`, { method: 'PATCH', body: JSON.stringify({ percent }) }),
  adminCancelOrganizerSubscription: (id: string) =>
    request<OrganizerSubscription>(`/platform/admin/organizations/${id}/subscription/cancel`, { method: 'POST' }),
  partnerSummary: () => request<PartnerSummary>('/platform/org/partner'),
  organization: () => request<PlatformOrganization>('/platform/org'),
  updateOrganization: (body: { name?: string; billingEmail?: string }) =>
    request<PlatformOrganization>('/platform/org', { method: 'PATCH', body: JSON.stringify(body) }),
  uploadOrganizationLogo: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const response = await fetch(`${API_URL}/platform/org/logo`, {
      method: 'POST', headers: { Authorization: `Bearer ${readPlatformToken() ?? ''}` }, body: form,
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      throw new Error(detail?.message ?? 'Could not upload your logo');
    }
    return await response.json() as { logoUrl: string };
  },
  resetOrganizationLogo: () => request<{ logoUrl: null }>('/platform/org/logo', { method: 'DELETE' }),
  weddings: () => request<Wedding[]>('/platform/org/weddings'),
  createWedding: (body: {
    brideName: string;
    groomName: string;
    displayName?: string;
    weddingDate?: string;
    venueName?: string;
    venueAddress?: string;
    clientEmail?: string;
  }) => request<Wedding>('/platform/org/weddings', { method: 'POST', body: JSON.stringify(body) }),
  wedding: (id: string) => request<WeddingDetail>(`/platform/org/weddings/${id}`),
  updateWedding: (id: string, body: { name?: string; weddingDate?: string; clientEmail?: string }) =>
    request<Wedding>(`/platform/org/weddings/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  archiveWedding: (id: string) => request<Wedding>(`/platform/org/weddings/${id}/archive`, { method: 'POST' }),
  restoreWedding: (id: string) => request<Wedding>(`/platform/org/weddings/${id}/restore`, { method: 'POST' }),
  inviteClient: (
    id: string,
    body: { email: string; role?: 'client_owner' | 'organizer_staff'; access: { level: AccessLevel; sections?: string[] } },
  ) =>
    request<{ joined: boolean; email: string; inviteUrl: string | null; expiresAt: string | null; emailed: boolean }>(
      `/platform/org/weddings/${id}/invite`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  // --- the organiser's team -------------------------------------------------
  team: () => request<Team>('/platform/org/staff'),
  inviteStaff: (body: { email: string; jobRole: StaffJobRole; customJobRole?: string }) =>
    request<{ email: string; inviteUrl: string; expiresAt: string; emailed: boolean }>('/platform/org/staff', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateStaffJobRole: (userId: string, jobRole: StaffJobRole, customJobRole?: string) =>
    request<{ id: string; jobRole: StaffJobRole }>(`/platform/org/staff/${encodeURIComponent(userId)}/job-role`, {
      method: 'PATCH', body: JSON.stringify({ jobRole, ...(customJobRole ? { customJobRole } : {}) }),
    }),
  assignStaffWedding: (userId: string, body: { weddingId?: string; weddingIds?: string[]; action?: 'assign' | 'unassign' }) =>
    request<Team>(`/platform/org/staff/${encodeURIComponent(userId)}/weddings`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  unassignStaffWedding: (userId: string, weddingId: string) =>
    request<Team>(`/platform/org/staff/${encodeURIComponent(userId)}/weddings/${encodeURIComponent(weddingId)}`, {
      method: 'DELETE',
    }),
  removeStaff: (userId: string) => request<unknown>(`/platform/org/staff/${userId}`, { method: 'DELETE' }),
  revokeInvite: (id: string, inviteId: string) =>
    request<unknown>(`/platform/org/weddings/${id}/invites/${inviteId}`, { method: 'DELETE' }),
  setClientAccess: (id: string, userId: string, body: { level: AccessLevel; sections?: string[] }) =>
    request<{ userId: string; access: AccessLevel; permissions: string[] | null }>(
      `/platform/org/weddings/${id}/members/${userId}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  removeMember: (id: string, userId: string) =>
    request<unknown>(`/platform/org/weddings/${id}/members/${userId}`, { method: 'DELETE' }),

  // --- the client's invitation ----------------------------------------------
  invitePreview: (token: string) =>
    request<InvitePreview>(`/platform/invites/${encodeURIComponent(token)}`, { auth: false }),
  acceptInvite: (token: string, body: { fullName: string; password: string }) =>
    request<SessionResult>(`/platform/invites/${encodeURIComponent(token)}/accept`, {
      method: 'POST',
      body: JSON.stringify(body),
      auth: false,
    }),

  // --- platform super-admin -------------------------------------------------
  developerOverview: () => request<DeveloperOverview>('/platform/developer/overview', { cache: 'no-store' }),
  adminOverview: () => request<PlatformOverview>('/platform/admin/overview'),
  adminAccounts: (options: { search?: string; limit?: number; offset?: number } = {}) =>
    request<Page<Account>>(`/platform/admin/accounts?${query(options)}`),
  adminSetAccountStatus: (id: string, status: 'active' | 'suspended') =>
    request<unknown>(`/platform/admin/accounts/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  adminGrantPlan: (id: string, planKey: PlanKey, billingCycle: BillingCycle) =>
    request<unknown>(`/platform/admin/accounts/${id}/grant`, {
      method: 'POST',
      body: JSON.stringify({ planKey, billingCycle }),
    }),
  adminDeleteAccount: (id: string) => request<unknown>(`/platform/admin/accounts/${id}`, { method: 'DELETE' }),
  adminOrganizations: (options: { search?: string; limit?: number; offset?: number } = {}) =>
    request<Page<OrganizerAccount>>(`/platform/admin/organizations?${query(options)}`),
  adminOrganizerCredits: (id: string) => request<PartnerSummary>(`/platform/admin/organizations/${id}/credits`, { cache: 'no-store' }),
  adminAdjustOrganizerCredits: (id: string, input: { amount: number; expectedBalance: number; requestId: string; note: string }) => request<PartnerSummary>(`/platform/admin/organizations/${id}/credits/adjust`, { method: 'POST', body: JSON.stringify(input) }),
  adminOrganization: (id: string) => request<OrganizerDetail>(`/platform/admin/organizations/${id}`),
  adminSetOrganizationStatus: (id: string, status: 'active' | 'suspended') =>
    request<unknown>(`/platform/admin/organizations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  /** Percent of each package sale this organiser earns. Applies to future
   *  sales only — what has already been earned keeps its own rate. */
  adminSetOrganizationCommission: (id: string, commissionPercent: number) =>
    request<unknown>(`/platform/admin/organizations/${id}/commission`, {
      method: 'PATCH',
      body: JSON.stringify({ commissionPercent }),
    }),
  // --- the marketing page's images -----------------------------------------
  marketingSlots: () =>
    request<Array<{
      key: string;
      label: string;
      hint: string;
      url: string | null;
      updatedBy: string | null;
      updatedAt: string | null;
    }>>('/platform/marketing/slots'),
  /**
   * Uploads a replacement for one slot. Sent as multipart, so the shared JSON
   * request helper is bypassed — it sets a Content-Type that would stop the
   * browser writing its own multipart boundary.
   */
  replaceMarketingImage: async (key: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    const response = await fetch(`${API_URL}/platform/marketing/images/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${readPlatformToken() ?? ''}` },
      body: form,
    });
    if (!response.ok) {
      const detail = (await response.json().catch(() => null)) as { message?: string } | null;
      throw new Error(detail?.message ?? 'That image could not be uploaded');
    }
    return (await response.json()) as { key: string; url: string };
  },
  resetMarketingImage: (key: string) =>
    request<{ key: string; url: null }>(`/platform/marketing/images/${encodeURIComponent(key)}`, {
      method: 'DELETE',
    }),

  adminLogins: (options: { failures?: boolean; search?: string; limit?: number; offset?: number } = {}) =>
    request<Page<LoginEvent>>(`/platform/admin/logins?${query(options)}`),
  adminPayments: (options: { status?: string; limit?: number; offset?: number } = {}) =>
    request<Page<Payment>>(`/platform/admin/payments?${query(options)}`),
  /**
   * Downloads one of the tables as CSV.
   *
   * Goes through fetch rather than a plain link because the export needs the
   * bearer token, which a link cannot carry.
   */
  adminExportCsv: async (kind: 'accounts' | 'organizations' | 'payments' | 'logins') => {
    const response = await fetch(`${API_URL}/platform/admin/export/${kind}`, {
      headers: { Authorization: `Bearer ${readPlatformToken() ?? ''}` },
    });
    if (!response.ok) throw new Error('That export could not be prepared');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  },
  adminAllPlans: () => request<Plan[]>('/plans/all'),
  adminUpdatePlan: (id: string, body: Partial<Plan>) =>
    request<Plan>(`/plans/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
};

export const TEAM_CHAT_UNREAD_CHANGED = 'team-chat-unread-changed';

export function notifyChatUnreadChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TEAM_CHAT_UNREAD_CHANGED));
  }
}
