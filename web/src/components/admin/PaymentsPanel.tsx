'use client';

import { FormEvent, useState } from 'react';
import { Gift, Plus, Upload } from 'lucide-react';
import type { Item } from '@/lib/types';
import type { FormValues } from '@/lib/admin-api';
import { CURRENCIES, currencyLabel } from '@/lib/currencies';
import { resolveMedia } from '@/lib/config';
import { plainText } from '@/components/FormattedText';
import { PanelTitle } from './PanelTitle';
import { Field } from './Field';
import { RichTextField } from './RichTextField';
import { FormFlash, useFlash } from './FormFlash';
import { EditableRecord, type EditField } from './EditableRecord';
import { useDragReorder } from './useDragReorder';

type PayType = 'link' | 'qr' | 'account';

const PAYMENT_FIELDS: EditField[] = [
  { name: 'name', label: 'Company / method name', wide: true, placeholder: 'e.g. PayPal, Wise, Bank transfer' },
  { name: 'logoUrl', label: 'Company logo URL', wide: true, placeholder: 'Upload a logo when adding, or paste its URL here' },
  { name: 'currency', label: 'Currency', type: 'select', options: CURRENCIES.map((c) => ({ value: c.code, label: currencyLabel(c.code) })) },
  { name: 'type', label: 'Payment type', type: 'select', options: [
    { value: 'link', label: 'Link (PayPal / Wise)' },
    { value: 'qr', label: 'QR code' },
    { value: 'account', label: 'Bank / account details' },
  ] },
  { name: 'link', label: 'Payment link (for Link type)', wide: true },
  { name: 'qrUrl', label: 'QR image URL (for QR type)', wide: true },
  { name: 'accountDetails', label: 'Account details (for Account type)', type: 'rich', wide: true },
  { name: 'description', label: 'Note for guests', type: 'rich', wide: true },
  { name: 'sortOrder', label: 'Display order', type: 'number' },
];

function typeLabel(t: string): string {
  return t === 'qr' ? 'QR code' : t === 'account' ? 'Account details' : 'Link';
}

function summary(p: Item): string {
  const note = plainText(String(p.description ?? ''));
  if (note) return note;
  if (p.type === 'link') return String(p.link ?? '');
  if (p.type === 'account') return 'Bank / account details';
  return 'Scan QR to pay';
}

/** Per-currency gift options guests see in the Send-gift popup. */
export function PaymentsPanel({ payments, onCreate, onUpdate, onDelete, onReorder, onUpload }: {
  payments: Item[];
  onCreate: (values: FormValues) => Promise<boolean>;
  onUpdate: (id: string, values: FormValues) => void;
  onDelete: (id: string) => void;
  onReorder: (ids: string[]) => void;
  onUpload: (file: File) => Promise<{ url: string }>;
}) {
  const [type, setType] = useState<PayType>('link');
  const [qrUrl, setQrUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const { flashing, flash } = useFlash();
  const { order, rowProps } = useDragReorder(payments, onReorder);

  async function chooseQr(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      setQrUrl((await onUpload(file)).url);
    } finally {
      setUploading(false);
    }
  }

  async function chooseLogo(file?: File) {
    if (!file) return;
    setUploadingLogo(true);
    try {
      setLogoUrl((await onUpload(file)).url);
    } finally {
      setUploadingLogo(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const values: FormValues = {
      name: String(data.get('name') ?? '').trim(),
      logoUrl,
      currency: String(data.get('currency') ?? ''),
      type,
      description: String(data.get('description') ?? '').trim(),
      sortOrder: Number(data.get('sortOrder') ?? 0),
      active: true,
    };
    if (type === 'link') values.link = String(data.get('link') ?? '').trim();
    if (type === 'qr') values.qrUrl = qrUrl;
    if (type === 'account') values.accountDetails = String(data.get('accountDetails') ?? '').trim();
    if (await onCreate(values)) {
      form.reset();
      setType('link');
      setQrUrl('');
      setLogoUrl('');
      flash();
    }
  }

  return (
    <section className="admin-panel" id="payments">
      <PanelTitle
        eyebrow="Manage content"
        title="Gifts & payment methods"
        description="The gift options a guest sees when they tap Send a gift. Logos appear on the grid of methods; a QR code is shown full-size for them to scan."
        icon={Gift}
      />
      <p className="panel-hint">
        Add a gift option per currency. Guests pick a currency in the Send-gift popup, then see the
        link, QR code, or account details you set here. Only the currencies you add are shown.
      </p>
      {flashing ? <FormFlash message="Payment method added" /> : (
      <form className="editor-form" onSubmit={submit}>
        <Field label="Payment company / method name" hint="Shown on the gift grid, for example PayPal, Wise, or Bank transfer." wide>
          <input name="name" placeholder="PayPal, Wise, Bank transfer…" required />
        </Field>
        <Field label="Company logo" hint="Upload the payment company logo shown on the gift grid." wide>
          <input name="logoUrl" value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} placeholder="Upload below, or paste an image URL" />
        </Field>
        <label className="upload-control">
          <Upload size={16} />{uploadingLogo ? 'Uploading…' : 'Upload company logo'}
          <input type="file" accept="image/*" onChange={(event) => void chooseLogo(event.target.files?.[0])} />
        </label>
        {logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="qr-preview" src={resolveMedia(logoUrl)} alt="Company logo preview" />
        )}
        <Field label="Currency" hint="Only currencies you add here are shown to guests.">
          <select name="currency" defaultValue="" required>
            <option value="" disabled>Select currency…</option>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{currencyLabel(c.code)}</option>)}
          </select>
        </Field>
        <Field label="Payment type" hint="How the guest completes the gift for this currency.">
          <select value={type} onChange={(e) => setType(e.target.value as PayType)}>
            <option value="link">Link (PayPal / Wise / etc.)</option>
            <option value="qr">QR code (scan to pay)</option>
            <option value="account">Bank / account details</option>
          </select>
        </Field>

        {type === 'link' && (
          <Field label="Payment link" hint="Opens in a new tab when the guest taps Pay." wide>
            <input name="link" placeholder="https://paypal.me/…" required />
          </Field>
        )}

        {type === 'qr' && (
          <>
            <Field label="QR code image" hint="Upload the QR image the guest scans to pay." wide>
              <input name="qrUrl" value={qrUrl} onChange={(e) => setQrUrl(e.target.value)} placeholder="Upload below, or paste an image URL" required />
            </Field>
            <label className="upload-control">
              <Upload size={16} />{uploading ? 'Uploading…' : 'Upload QR image'}
              <input type="file" accept="image/*" onChange={(e) => void chooseQr(e.target.files?.[0])} />
            </label>
            {qrUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="qr-preview" src={resolveMedia(qrUrl)} alt="QR preview" />
            )}
          </>
        )}

        {type === 'account' && (
          <Field label="Account details" hint="Bank name, account number, IBAN, etc. Use the toolbar to add bold or links." wide>
            <RichTextField name="accountDetails" rows={3} placeholder="Bank name, account number, IBAN…" />
          </Field>
        )}

        <Field label="Note for guests (optional)" hint="e.g. the purpose, or a reference to add to the payment. Use the toolbar to style it." wide>
          <RichTextField name="description" rows={2} placeholder="e.g. Please add your name as the payment reference." />
        </Field>
        <Field label="Display order" hint="Lower numbers show first in the dropdown.">
          <input name="sortOrder" type="number" defaultValue="0" placeholder="0" />
        </Field>
        <button className="primary-button"><Plus size={17} />Add payment method</button>
      </form>
      )}

      <div className="content-records">
        {order.length === 0 && <p className="admin-empty">No payment methods yet. Add one above.</p>}
        {order.map((p, index) => (
          <EditableRecord
            key={String(p.id)}
            item={p}
            fields={PAYMENT_FIELDS}
            title={`${String(p.name || typeLabel(String(p.type)))} · ${String(p.currency)}`}
            subtitle={summary(p)}
            leading={p.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="carousel-thumb" src={resolveMedia(String(p.logoUrl))} alt="" />
            ) : undefined}
            position={index + 1}
            rowProps={rowProps(index)}
            onSave={onUpdate}
            onDelete={onDelete}
          />
        ))}
      </div>
    </section>
  );
}
