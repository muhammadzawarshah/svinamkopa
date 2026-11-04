'use client';

import Image from 'next/image';
import { useState, type FormEvent } from 'react';
import { Building2, Check, Eye, Image as ImageIcon, ShieldCheck, Sparkles, Trash2, Upload } from 'lucide-react';
import { platformApi } from '@/lib/platform-api';
import type { PlatformOrganization } from '@/lib/platform-session';
import { resolveMedia } from '@/lib/config';
import { BRANDING_UPDATED_EVENT, DEFAULT_LOGO } from '@/components/brand/WeddingLogo';
import '@/styles/branding-page.css';
import {PlanningModal} from './PlanningModal';

export function OrganizerBrandingPanel({
  initialLogo,
  initialName,
  onUpdated,
}: {
  initialLogo?: string | null;
  initialName?: string | null;
  onUpdated?: (org: PlatformOrganization) => void;
}) {
  const [modal,setModal]=useState<'logo'|'name'|null>(null);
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
      setModal(null);
      setSuccess(reset ? 'Logo reset to default.' : 'Company logo updated.');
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
      setSuccess('Company name saved successfully.');
      setModal(null);
      onUpdated?.(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update company name');
    } finally {
      setBusyName(false);
    }
  }

  const isBusy = busyLogo || busyName;
  const isNameChanged = companyName.trim() !== (initialName ?? '').trim();
  const currentLogoSrc = logo ? resolveMedia(logo) : DEFAULT_LOGO;
  const displayName = companyName.trim() || initialName || 'Your Business';

  return (
    <div className="ob-layout-grid">
      {/* Left Column: Settings Cards */}
      <div className="ob-settings-col">
        {error && <div className="ob-alert is-error" role="alert">{error}</div>}
        {success && <div className="ob-alert is-success" role="status"><Check size={16} /> {success}</div>}

        {/* Card 1: Company Logo */}
        <section className="ob-card" aria-labelledby="ob-logo-heading">
          <div className="ob-card-head">
            <div className="ob-card-icon">
              <ImageIcon size={20} />
            </div>
            <div>
              <h2 id="ob-logo-heading" className="ob-card-title">Company Logo</h2>
              <p className="ob-card-subtitle">Square image displayed in workspace navigation and client portals</p>
            </div>
          </div>

          <div className="ob-logo-flex">
            <div className="ob-avatar-ring">
              <Image
                src={currentLogoSrc}
                alt="Company logo preview"
                width={84}
                height={84}
                unoptimized={!!logo}
              />
            </div>

            <button type="button" className="pf-btn" onClick={()=>{setError('');setModal('logo');}}>Edit logo</button>
            {modal==='logo'&&<PlanningModal title="Edit company logo" onClose={()=>setModal(null)} busy={isBusy}><div className="planning-form"><h3>Edit company logo</h3>{error&&<p className="pf-error" role="alert">{error}</p>}<div className="ob-logo-controls">
              <div className="ob-btn-row">
                <label className="ob-upload-btn">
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
                    className="ob-remove-btn"
                    disabled={isBusy}
                    onClick={() => void handleLogo(undefined, true)}
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                )}
              </div>

              <div className="ob-badge-group">
                <span className={`ob-meta-badge ${logo ? 'is-live' : ''}`}>
                  <ShieldCheck size={12} />
                  {logo ? 'Custom logo active' : 'Default mark'}
                </span>
                <span className="ob-meta-badge">PNG, JPEG, WebP</span>
                <span className="ob-meta-badge">Max 5 MB</span>
              </div>
            </div></div></PlanningModal>}
          </div>
        </section>

        {/* Card 2: Company Name */}
        <section className="ob-card" aria-labelledby="ob-name-heading">
          <div className="ob-card-head">
            <div className="ob-card-icon">
              <Building2 size={20} />
            </div>
            <div>
              <h2 id="ob-name-heading" className="ob-card-title">Company Name</h2>
              <p className="ob-card-subtitle">Your studio name displayed across all wedding sites and dashboards</p>
            </div>
          </div>

          <p>{initialName || 'Your Business'}</p><button type="button" className="pf-btn" onClick={()=>{setCompanyName(initialName??'');setError('');setModal('name');}}>Edit company name</button>
          {modal==='name'&&<PlanningModal title="Edit company name" onClose={()=>setModal(null)} busy={isBusy}><form className="planning-form" onSubmit={handleNameSubmit}><h3>Edit company name</h3>{error&&<p className="pf-error" role="alert">{error}</p>}
            <div className="ob-input-row">
              <div className="ob-input-field">
                <span className="ob-input-prefix">
                  <Building2 size={16} />
                </span>
                <input
                  type="text"
                  className="ob-text-input"
                  placeholder="e.g. Royal Wedding Studio"
                  maxLength={120}
                  value={companyName}
                  disabled={isBusy}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                className="ob-save-btn"
                disabled={isBusy || !companyName.trim() || !isNameChanged}
              >
                {busyName ? 'Saving…' : 'Save name'}
              </button>
            </div>
            <p className="ob-input-hint">
              Updates your agency brand on navigation menus, wedding invitations, and receipts.
            </p>
          </form></PlanningModal>}
        </section>
      </div>

      {/* Right Column: Live Showcase Mockup */}
      <aside className="ob-preview-sticky" aria-label="Brand live preview">
        <div className="ob-preview-panel">
          <div className="ob-preview-header">
            <span className="ob-preview-tag">
              <span className="ob-preview-live-dot" />
              Live Brand Preview
            </span>
            <Eye size={15} color="#6d7a60" />
          </div>

          <div className="ob-preview-body">
            {/* Mockup 1: Workspace Top Navigation */}
            <div className="ob-mockup-window">
              <div className="ob-mockup-browser-head">
                <span className="ob-browser-dot" />
                <span className="ob-browser-dot" />
                <span className="ob-browser-dot" />
              </div>
              <div className="ob-mockup-nav">
                <div className="ob-mockup-brand-side">
                  <div className="ob-mockup-logo-circle">
                    <Image
                      src={currentLogoSrc}
                      alt="Mini preview"
                      width={32}
                      height={32}
                      unoptimized={!!logo}
                    />
                  </div>
                  <div className="ob-mockup-brand-names">
                    <strong>{displayName}</strong>
                    <small>Organiser Workspace</small>
                  </div>
                </div>
                <div className="ob-mockup-nav-meta">
                  <span className="ob-mockup-pill">LV</span>
                  <span className="ob-mockup-pill">EN</span>
                </div>
              </div>
            </div>

            {/* Mockup 2: Client Portal Wedding Badge */}
            <div className="ob-client-badge-mockup">
              <div className="ob-client-badge-logo">
                <Image
                  src={currentLogoSrc}
                  alt="Client portal badge"
                  width={44}
                  height={44}
                  unoptimized={!!logo}
                />
              </div>
              <div className="ob-client-badge-info">
                <span className="ob-client-badge-label">Wedding Planned By</span>
                <strong className="ob-client-badge-title">{displayName}</strong>
                <span className="ob-client-badge-sub">Wedding Studio Partner</span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
