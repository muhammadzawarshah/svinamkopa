import { MailboxesModule } from './mailboxes/mailboxes.module';
import { BudgetsModule } from './budgets/budgets.module';
import { MeetingsModule } from './meetings/meetings.module';
import { DeveloperModule } from './developer/developer.module';
import { PlanningModule } from './planning/planning.module';
import { WorkspaceThemeModule } from './workspace-theme/workspace-theme.module';
import { AssistantModule } from './assistant/assistant.module';
import { CustomizationModule } from './customization/customization.module';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { PlatformAdminModule } from './admin/platform-admin.module';
import { PlatformAuthModule } from './auth/platform-auth.module';
import { BillingModule } from './billing/billing.module';
import { MailModule } from './mail/mail.module';
import { MarketingModule } from './marketing/marketing.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { PlansModule } from './plans/plans.module';
import { TenancyModule } from './tenancy/tenancy.module';
import { CustomerDataModule } from './customer-data/customer-data.module';
import { NotificationsModule } from './notifications/notifications.module';
import { TeamChatModule } from './team-chat/team-chat.module';
import { TenantMiddleware } from './tenancy/tenant.middleware';

/**
 * The SaaS layer: accounts, workspaces, packages, payments, and the platform
 * owner's dashboard. It also installs the middleware that resolves a workspace
 * for every request in the application, including the wedding-side routes.
 */
@Module({
  imports: [BudgetsModule, MeetingsModule, DeveloperModule, PlanningModule, WorkspaceThemeModule, CustomizationModule,
    MailModule,
    MailboxesModule,
    TenancyModule,
    PlatformAuthModule,
    PlansModule,
    BillingModule,
    OrganizationsModule,
    TeamChatModule,
    MarketingModule,
    PlatformAdminModule,
    CustomerDataModule,
    NotificationsModule,
    AssistantModule,
  ],
})
export class PlatformModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Every route, wedding-side included: controllers read `req.tenantId`
    // through the @TenantId() decorator and must never see it unset.
    consumer.apply(TenantMiddleware).forRoutes('*');
  }
}
