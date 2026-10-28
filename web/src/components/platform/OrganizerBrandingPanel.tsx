'use client';

import Image from 'next/image';
import { useState, type FormEvent } from 'react';
import { Check, Trash2, Upload } from 'lucide-react';
import { platformApi } from '@/lib/platform-api';
import type { PlatformOrganization } from '@/lib/platform-session';
import { resolveMedia } from '@/lib/config';
import { BRANDING_UPDATED_EVENT, DEFAULT_LOGO } from '@/components/brand/WeddingLogo';

export function OrganizerBrandingPanel({
  initialLogo,
  initialName,
  onUpdated,
}: {
  initialLogo?: string | null;
  initialName?: string | null;
  onUpdated?: (org: PlatformOrganization) => void;
}) {
  const [logo, setLogo] = useState(initialLogo ?? null);
  const [companyName, setCompanyName] = useState(initialName ?? '');
  const [busyLogo, setBusyLogo] = useState(false);
  const [busyName, setBusyName] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  async function handleLogo(file?: File, reset = false) {
    if (!reset && !file) return;
    setError('');
    setSuccess('');
    if (file && file.size > 5 * 1024 * 1024) {
      setError('File must be smaller than 5 MB.');
      return;
    }
    setBusyLogo(true);
    try {
      const result = reset
        ? await platformApi.resetOrganizationLogo()
        : await platformApi.uploadOrganizationLogo(file!);
      setLogo(result.logoUrl);
      window.dispatchEvent(new Event(BRANDING_UPDATED_EVENT));
      setSuccess(reset ? 'Logo removed.' : 'Logo updated.');
      if (onUpdated) {
        const fresh = await platformApi.organization().catch(() => null);
        if (fresh) onUpdated(fresh);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save logo');
    } finally {
      setBusyLogo(false);
    }
  }

  async function handleNameSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = companyName.trim();
    if (!trimmed) {
      setError('Please enter a company name.');
      return;
    }
    if (trimmed.length < 2 || trimmed.length > 120) {
      setError('Company name must be between 2 and 120 characters.');
      return;
    }
    setError('');
    setSuccess('');
    setBusyName(true);
    try {
      const updated = await platformApi.updateOrganization({ name: trimmed });
      setCompanyName(updated.name);
      window.dispatchEvent(new Event(BRANDING_UPDATED_EVENT));
      setSuccess('Company name updated.');
      onUpdated?.(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update company name');
    } finally {
      setBusyName(false);
    }
  }

  const isBusy = busyLogo || busyName;
  const isNameChanged = companyName.trim() !== (initialName ?? '').trim();

  return (
    <div className="branding-settings-card">
      {error && <div className="branding-alert error" role="alert">{error}</div>}
      {success && <div className="branding-alert success" role="status"><Check size={16} /> {success}</div>}

      {/* Row 1: Company Logo */}
      <div className="branding-setting-row">
        <div className="branding-setting-label">
          <strong>Company Logo</strong>
          <small>Square image (PNG, JPEG, WebP)</small>
        </div>
        <div className="branding-setting-content branding-logo-inline">
          <div className="branding-avatar">
            <Image
              src={logo ? resolveMedia(logo) : DEFAULT_LOGO}
              alt="Company logo"
              width={64}
              height={64}
              unoptimized={!!logo}
            />
          </div>
          <div className="branding-actions-inline">
            <label className="branding-btn branding-btn-upload">
              <Upload size={14} />
              <span>{busyLogo ? 'Uploading…' : logo ? 'Change logo' : 'Upload logo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={isBusy}
                onChange={(e) => {
                  void handleLogo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            {logo && (
              <button
                type="button"
                className="branding-btn branding-btn-remove"
                disabled={isBusy}
                onClick={() => void handleLogo(undefined, true)}
              >
                <Trash2 size={14} /> Remove
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Company Name */}
      <div className="branding-setting-row">
        <div className="branding-setting-label">
          <strong>Company Name</strong>
          <small>Displayed in navigation and on client websites</small>
        </div>
        <div className="branding-setting-content">
          <form onSubmit={handleNameSubmit} className="branding-input-group">
            <input
              type="text"
              className="branding-input"
              placeholder="e.g. Royal Wedding Studio"
              maxLength={120}
              value={companyName}
              disabled={isBusy}
              onChange={(e) => setCompanyName(e.target.value)}
              required
            />
            <button
              type="submit"
              className="branding-btn branding-btn-save"
              disabled={isBusy || !companyName.trim() || !isNameChanged}
            >
              {busyName ? 'Saving…' : 'Save'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
