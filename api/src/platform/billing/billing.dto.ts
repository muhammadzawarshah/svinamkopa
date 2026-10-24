import { IsEnum, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { BillingCycle, PaymentProvider, PlanKey } from '../platform.enums';

export class StartCheckoutDto {
  @IsEnum(PlanKey, { message: 'Unknown package' }) planKey!: PlanKey;
  @IsEnum(BillingCycle, { message: 'Unknown billing cycle' }) billingCycle!: BillingCycle;
  @IsEnum(PaymentProvider, { message: 'Choose card or PayPal' }) provider!: PaymentProvider;
  /**
   * Which wedding is being paid for. An organiser buys a package per client,
   * so the workspace cannot be inferred from the account. Omitted by a couple
   * buying for their own workspace, which is still the default.
   */
  @IsOptional() @IsUUID() tenantId?: string;
}

/** A price check before checkout. See StartCheckoutDto. */
export class QuoteDto {
  @IsEnum(PlanKey, { message: 'Unknown package' }) planKey!: PlanKey;
  @IsEnum(BillingCycle, { message: 'Unknown billing cycle' }) billingCycle!: BillingCycle;
  @IsOptional() @IsUUID() tenantId?: string;
}

export class CapturePayPalDto {
  @IsString() @Length(1, 64) orderId!: string;
  /** The wedding the approved order belongs to. See StartCheckoutDto. */
  @IsOptional() @IsUUID() tenantId?: string;
}

export class GrantPlanDto {
  @IsEnum(PlanKey, { message: 'Unknown package' }) planKey!: PlanKey;
  @IsOptional() @IsEnum(BillingCycle) billingCycle?: BillingCycle;
}

/**
 * Finishing a checkout from a client that never sees our return page.
 *
 * The mobile app sends the buyer to the provider in a browser and comes back
 * to itself, so the web completion page — which is what captures a PayPal
 * order today — is never loaded. The app names the subscription it started
 * instead, and the server does whatever that provider still needs.
 */
export class ConfirmCheckoutDto {
  @IsUUID() subscriptionId!: string;
  /** The wedding the purchase was for. See StartCheckoutDto. */
  @IsOptional() @IsUUID() tenantId?: string;
}
