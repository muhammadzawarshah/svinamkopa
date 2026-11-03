/**
 * The SaaS layer that sits on top of the wedding app. Everything in
 * `src/platform` is about *who owns a site and what they paid for*; the
 * modules under `src/modules` remain about the contents of one site.
 */

/** The three things a customer can buy. */
export enum PlanKey {
  /** Facebook-style memories feed only: upload, browse, react, comment. */
  Memories = 'memories',
  /** The wedding website only: hero, events, family, gallery, gifts. */
  Website = 'website',
  /** Both, sold as one cheaper bundle. */
  Complete = 'complete',
}

/**
 * Capabilities a plan unlocks. Kept separate from PlanKey so the bundle is
 * simply "both features" rather than a third code path everywhere.
 */
export enum PlanFeature {
  Memories = 'memories',
  Website = 'website',
}

/** Which features each package grants. Single source of truth for gating. */
export const PLAN_FEATURES: Record<PlanKey, PlanFeature[]> = {
  [PlanKey.Memories]: [PlanFeature.Memories],
  [PlanKey.Website]: [PlanFeature.Website],
  [PlanKey.Complete]: [PlanFeature.Memories, PlanFeature.Website],
};

/** How a subscription is billed. `lifetime` is a single one-off payment. */
export enum BillingCycle {
  Monthly = 'monthly',
  Yearly = 'yearly',
  Lifetime = 'lifetime',
}

export enum SubscriptionStatus {
  /** Checkout started, money not confirmed yet. */
  Pending = 'pending',
  Active = 'active',
  /** Owner cancelled; stays usable until `expiresAt`. */
  Cancelled = 'cancelled',
  Expired = 'expired',
}

export enum PaymentProvider {
  Stripe = 'stripe',
  PayPal = 'paypal',
}

export enum PaymentStatus {
  Pending = 'pending',
  Paid = 'paid',
  Failed = 'failed',
  Refunded = 'refunded',
}

/** Roles on the platform itself — unrelated to a site's guest/organiser roles. */
export enum PlatformRole {
  /** A couple who signed up for themselves and owns one tenant. */
  Owner = 'owner',
  /** A wedding organiser's account. Owns an organisation, and through it any
   *  number of weddings, each bought and billed on its own. */
  OrganizerOwner = 'organizer_owner',
  /** Someone on the organiser's team. Sees only the weddings they are a
   *  member of, and never the organisation's billing. */
  OrganizerStaff = 'organizer_staff',
  /** The couple an organiser built a site for. Joined to exactly one wedding
   *  through `tenant_members`, with whatever sections the organiser granted. */
  Client = 'client',
  /** Us. Sees every account, every payment, and sets the prices. */
  SuperAdmin = 'platform_super_admin',
  /** Platform support desk — chats with and assists wedding organisers. */
  Support = 'platform_support',
  /** Technical operations; separate from platform business administration. */
  Developer = 'platform_developer',
  Sales = 'platform_sales',
  Marketing = 'platform_marketing',
  Finance = 'platform_finance',
  Accounts = 'platform_accounts',
}

/** How one platform account is attached to one wedding. */
export enum TenantMemberRole {
  /** The couple's own account — the client the wedding was built for. */
  ClientOwner = 'client_owner',
  /** An additional couple-side login (a parent, a sibling helping out). */
  ClientMember = 'client_member',
  /** An organiser's team member assigned to this one wedding. */
  OrganizerStaff = 'organizer_staff',
}

/** Which of the two signup shapes the form is asking for. */
export enum AccountType {
  /** A couple signing up for their own wedding. Gets a workspace and a trial. */
  Couple = 'couple',
  /** A wedding organiser signing up their business. Gets no workspace; they
   *  create one wedding at a time, each with its own package. */
  Organizer = 'organizer',
}

/** Roles that may buy packages and create weddings for an organisation. */
export const ORGANIZER_ROLES = [PlatformRole.OrganizerOwner, PlatformRole.OrganizerStaff] as const;

export enum TenantStatus {
  Active = 'active',
  /** Suspended by the platform super-admin — site goes dark, data is kept. */
  Suspended = 'suspended',
}

/** Free evaluation window a brand-new account gets before it must pay. */
export const TRIAL_DAYS = 2;

/**
 * The images on the public marketing page, in the order they appear.
 *
 * The platform owner replaces any of these from their console; whatever they
 * do not replace falls back to the file shipped in `public/marketing/` under
 * the same name. Adding a slot here is all it takes for the console to offer
 * it — the page reads the same list.
 */
export const MARKETING_SLOTS = [
  { key: 'hero', label: 'Hero background', hint: 'Wide and warm, with the subject on the right — the headline covers the left half.' },
  { key: 'couple', label: 'Invitation card', hint: 'The couple, close crop. Shown at 4:3.' },
  { key: 'detail', label: 'Features detail', hint: 'Tall portrait shot — hands, rings, flowers, mehndi.' },
  { key: 'venue', label: 'Behind the pricing', hint: 'Wide venue or decor. Dimmed to about 7%, so contrast barely matters.' },
  { key: 'closing', label: 'Closing invitation', hint: 'The emotional one — dancing, sparklers, the send-off.' },
  { key: 'auth', label: 'Sign-in panel', hint: 'Tall portrait, shown beside the sign-in and create-account forms. Text sits over the top and bottom, so keep the middle busy and the ends calm.' },
  { key: 'ribbon-1', label: 'Ribbon 1', hint: 'Square. All five should be crops from one wedding, same colour grade.' },
  { key: 'ribbon-2', label: 'Ribbon 2', hint: 'Square.' },
  { key: 'ribbon-3', label: 'Ribbon 3', hint: 'Square.' },
  { key: 'ribbon-4', label: 'Ribbon 4', hint: 'Square.' },
  { key: 'ribbon-5', label: 'Ribbon 5', hint: 'Square.' },
] as const;

export type MarketingSlot = (typeof MARKETING_SLOTS)[number]['key'];

export const MARKETING_SLOT_KEYS: readonly string[] = MARKETING_SLOTS.map((slot) => slot.key);
