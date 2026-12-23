'use client';

import Link from 'next/link';
import { ArrowRight, Clock, Lock, Sparkles } from 'lucide-react';
import type { DashboardAccess } from '@/lib/platform-api';
import { formatDateTime } from '@/lib/format-date';
import styles from './DashboardTrialOverlay.module.css';

// Each sentence below is built as one string, so it reaches the page as a single text
// node: the LV translator matches whole text nodes and cannot translate split pieces.

function formatExpiry(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return formatDateTime(date);
}

function remainingLabel(access: DashboardAccess): string {
  if (access.hoursRemaining !== null && access.hoursRemaining < 24) {
    return `${access.hoursRemaining} ${access.hoursRemaining === 1 ? 'hour' : 'hours'} left`;
  }
  const days = access.daysRemaining ?? access.trialDays;
  return `${days} ${days === 1 ? 'day' : 'days'} left`;
}

export function TrialWelcomeModal({
  access,
  isOrganizerAccount,
  fullName,
  busy,
  onStart,
  onViewPackages,
}: {
  access: DashboardAccess;
  isOrganizerAccount: boolean;
  fullName?: string | null;
  busy?: boolean;
  onStart: () => void;
  onViewPackages: () => void;
}) {
  const firstName = fullName?.trim().split(/\s+/)[0];
  const expiryText = formatExpiry(access.expiresAt);

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="trial-welcome-title">
      <div className={styles.modal}>
        <div className={styles.iconWrap} aria-hidden="true">
          <Sparkles size={28} />
        </div>
        <div>
          <span className={styles.badge}>{`${access.trialDays}-day free trial`}</span>
        </div>
        <h2 id="trial-welcome-title" className={styles.title}>
          {`${firstName ? `Welcome, ${firstName}!` : 'Welcome!'} Your ${access.trialDays}-day free trial starts now`}
        </h2>
        <p className={styles.body}>
          {isOrganizerAccount
            ? `Explore your organiser dashboard, create weddings, collaborate with your team, and try all studio features free for ${access.trialDays} days. Once your free trial ends, you will need to buy a package to continue using the dashboard.`
            : `Explore your wedding dashboard, set up your wedding website, invite guests, and try all features free for ${access.trialDays} days. Once your free trial ends, you will need to buy a package to continue using the dashboard.`}
        </p>
        {expiryText && (
          <div className={styles.metaBox}>
            <Clock size={16} aria-hidden="true" />
            <span>{`Free trial ends ${expiryText}`}</span>
          </div>
        )}
        <div className={styles.actions}>
          <button
            type="button"
            className="pf-btn pf-btn-primary"
            disabled={busy}
            onClick={onStart}
          >
            {busy ? 'Starting…' : 'Start exploring dashboard'}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          {access.canPurchase && (
            <button
              type="button"
              className="pf-btn"
              disabled={busy}
              onClick={onViewPackages}
            >
              View packages
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function TrialStatusBanner({
  access,
  onPackagePage,
}: {
  access: DashboardAccess;
  onPackagePage: boolean;
}) {
  if (access.hasPaidPackage) return null;

  if (access.locked && onPackagePage) {
    return (
      <div className={`${styles.banner} ${styles.bannerExpired}`} role="alert">
        <div className={styles.bannerCopy}>
          <Lock size={17} aria-hidden="true" />
          <span>
            <strong>{`Your ${access.trialDays}-day free trial has ended.`}</strong>{' '}
            <span>Buy a package below to unlock full access to your dashboard.</span>
          </span>
        </div>
      </div>
    );
  }

  if (!access.locked && access.isTrial) {
    const expiryText = formatExpiry(access.expiresAt);
    return (
      <div className={styles.banner} role="status">
        <div className={styles.bannerCopy}>
          <Clock size={16} aria-hidden="true" />
          <span>
            <strong>{`Free trial · ${remainingLabel(access)}`}</strong>
            {expiryText && <>{' '}<span>{`(ends ${expiryText})`}</span></>}
          </span>
        </div>
        {access.canPurchase && !onPackagePage && (
          <Link href={access.packageHref} className="pf-btn pf-btn-sm pf-btn-primary">
            Buy package
          </Link>
        )}
      </div>
    );
  }

  return null;
}

export function TrialExpiredLockScreen({
  access,
  isOrganizerAccount,
  onSignOut,
}: {
  access: DashboardAccess;
  isOrganizerAccount: boolean;
  onSignOut: () => void;
}) {
  return (
    <div className={styles.lockWrap}>
      <section className={styles.lockCard} aria-labelledby="trial-expired-title">
        <div className={`${styles.iconWrap} ${styles.iconWrapLocked}`} aria-hidden="true">
          <Lock size={28} />
        </div>
        <div>
          <span className={`${styles.badge} ${styles.badgeLocked}`}>
            Free trial ended
          </span>
        </div>
        <h1 id="trial-expired-title" className={styles.title}>
          {`Your ${access.trialDays}-day free trial has ended`}
        </h1>
        <p className={styles.body}>
          {access.canPurchase
            ? isOrganizerAccount
              ? `Your ${access.trialDays}-day free trial is over. Subscribe to an organiser package to unlock your dashboard and keep managing your weddings.`
              : `Your ${access.trialDays}-day free trial is over. Buy a wedding package to unlock your dashboard and bring your wedding workspace back online.`
            : `This workspace’s ${access.trialDays}-day free trial has ended. Please ask your account owner to buy a package to restore dashboard access.`}
        </p>
        <div className={styles.actions}>
          {access.canPurchase && (
            <Link href={access.packageHref} className="pf-btn pf-btn-primary">
              Buy a package
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
          <button type="button" className="pf-btn" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}
