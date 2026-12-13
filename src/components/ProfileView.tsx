import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Mail, Save, User } from 'lucide-react';
import { formatCurrency, validateProfileSettings } from '../lib/domain';
import type { CurrencyCode, UserWorkspaceSettings } from '../types/freelancer';

interface ProfileViewProps {
  settings: UserWorkspaceSettings;
  authMode: 'local' | 'cloud';
  userEmail?: string | null;
  onSaveProfile: (next: UserWorkspaceSettings) => Promise<void> | void;
}

const CURRENCIES: { code: CurrencyCode; label: string }[] = [
  { code: 'USD', label: 'USD — US Dollar ($)' },
  { code: 'EUR', label: 'EUR — Euro (€)' },
  { code: 'GBP', label: 'GBP — British Pound (£)' },
  { code: 'INR', label: 'INR — Indian Rupee (₹)' },
  { code: 'CAD', label: 'CAD — Canadian Dollar (CA$)' },
  { code: 'AUD', label: 'AUD — Australian Dollar (A$)' },
];

export function ProfileView({
  settings,
  authMode,
  userEmail,
  onSaveProfile,
}: ProfileViewProps) {
  const [studioName, setStudioName] = useState(settings.studioName);
  const [ownerName, setOwnerName] = useState(settings.ownerName);
  const [ownerEmail, setOwnerEmail] = useState(settings.ownerEmail);
  const [currency, setCurrency] = useState<CurrencyCode>(settings.currency);
  const [defaultTaxRate, setDefaultTaxRate] = useState(String(settings.defaultTaxRate));
  const [defaultPaymentTermsDays, setDefaultPaymentTermsDays] = useState(
    String(settings.defaultPaymentTermsDays),
  );
  const [formError, setFormError] = useState('');
  const [savedOk, setSavedOk] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStudioName(settings.studioName);
    setOwnerName(settings.ownerName);
    setOwnerEmail(settings.ownerEmail);
    setCurrency(settings.currency);
    setDefaultTaxRate(String(settings.defaultTaxRate));
    setDefaultPaymentTermsDays(String(settings.defaultPaymentTermsDays));
  }, [settings]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSavedOk(false);

    const validation = validateProfileSettings({
      studioName,
      ownerName,
      ownerEmail,
      currency,
      defaultTaxRate: Number(defaultTaxRate),
      defaultPaymentTermsDays: Number(defaultPaymentTermsDays),
    });

    if (!validation.valid) {
      setFormError(validation.error);
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        ...settings,
        ...validation.normalized,
        updatedAt: new Date().toISOString(),
      });
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Studio Profile & Billing Defaults</h1>
        <p className="text-sm text-slate-500 mt-1">
          Update your studio identity, contact details, default currency, and invoice terms.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          {formError && (
            <div
              role="alert"
              className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-studio-name" className="block text-xs font-medium text-slate-700 mb-1">
                Studio or Business Name
              </label>
              <input
                id="profile-studio-name"
                type="text"
                required
                maxLength={120}
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                placeholder="Northwind Independent Studio"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="profile-owner-name" className="block text-xs font-medium text-slate-700 mb-1">
                Your Full Name
              </label>
              <input
                id="profile-owner-name"
                type="text"
                required
                maxLength={120}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Rohan Deshpande"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-owner-email" className="block text-xs font-medium text-slate-700 mb-1">
                Billing Contact Email
              </label>
              <input
                id="profile-owner-email"
                type="email"
                required
                maxLength={160}
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="billing@studio.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="profile-currency" className="block text-xs font-medium text-slate-700 mb-1">
                Workspace Currency
              </label>
              <select
                id="profile-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="profile-tax-rate" className="block text-xs font-medium text-slate-700 mb-1">
                Default Invoice Tax Rate (%)
              </label>
              <input
                id="profile-tax-rate"
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={defaultTaxRate}
                onChange={(e) => setDefaultTaxRate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="profile-terms-days" className="block text-xs font-medium text-slate-700 mb-1">
                Default Payment Terms (days)
              </label>
              <input
                id="profile-terms-days"
                type="number"
                min={0}
                max={180}
                value={defaultPaymentTermsDays}
                onChange={(e) => setDefaultPaymentTermsDays(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedOk ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                Profile changes saved
              </span>
            ) : (
              <span className="text-xs text-slate-400">
                {authMode === 'cloud' && userEmail
                  ? `Synced to Google account (${userEmail})`
                  : 'Stored locally in browser preview'}
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>

        {/* Live Branding Preview */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 self-start">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Invoice & Portal Header Preview</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Appears on client portals, invoices, and automated reminders.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/src/assets/images/avatar_freelancer_studio_1797142841794.jpg"
                alt={`${ownerName || 'Studio owner'} portrait`}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate font-display">
                  {studioName || 'Your Studio Name'}
                </p>
                <p className="text-xs text-slate-500 truncate">{ownerName || 'Your Name'}</p>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200 text-xs text-slate-600">
              <p className="flex items-center gap-2 truncate">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{ownerEmail || 'email@studio.com'}</span>
              </p>
              <p className="flex items-center gap-2">
                <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-mono-num">
                  Default Net {Number(defaultPaymentTermsDays) || 0}d · Tax {Number(defaultTaxRate) || 0}%
                </span>
              </p>
              <p className="flex items-center gap-2">
                <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-mono-num">
                  Sample total: {formatCurrency(2500 * (1 + (Number(defaultTaxRate) || 0) / 100), currency)}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
