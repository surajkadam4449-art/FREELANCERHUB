import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { computeEffectiveInvoiceStatus, formatCurrency, generatePortalToken, getTodayIsoDate } from '../lib/domain';
import type { ClientRecord, ClientStatus, InvoiceRecord, UserWorkspaceSettings } from '../types/freelancer';

interface ClientsViewProps {
  clients: ClientRecord[];
  invoices: InvoiceRecord[];
  settings: UserWorkspaceSettings;
  onSaveClient: (client: ClientRecord, isNew: boolean) => Promise<void> | void;
  onDeleteClient: (clientId: string) => Promise<void> | void;
  onOpenPortal: (portalToken: string) => void;
}

export function ClientsView({
  clients,
  invoices,
  settings,
  onSaveClient,
  onDeleteClient,
  onOpenPortal,
}: ClientsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ClientStatus>('all');
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<ClientStatus>('active');
  const [paymentTermsDays, setPaymentTermsDays] = useState('14');
  const [hourlyRate, setHourlyRate] = useState('150');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const todayIso = getTodayIsoDate();

  const clientFinancials = useMemo(() => {
    const map = new Map<string, { billed: number; outstanding: number; count: number }>();
    for (const inv of invoices) {
      if (inv.status === 'draft') continue;
      const entry = map.get(inv.clientId) ?? { billed: 0, outstanding: 0, count: 0 };
      entry.billed += inv.totalAmount;
      entry.count += 1;
      const eff = computeEffectiveInvoiceStatus(inv, todayIso);
      if (eff === 'sent' || eff === 'overdue') {
        entry.outstanding += inv.totalAmount;
      }
      map.set(inv.clientId, entry);
    }
    return map;
  }, [invoices, todayIso]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusFilter]);

  function openNewModal() {
    setEditingClient(null);
    setName('');
    setCompany('');
    setEmail('');
    setPhone('');
    setStatus('active');
    setPaymentTermsDays(String(settings.defaultPaymentTermsDays));
    setHourlyRate('150');
    setNotes('');
    setFormError('');
    setIsModalOpen(true);
  }

  function openEditModal(client: ClientRecord) {
    setEditingClient(client);
    setName(client.name);
    setCompany(client.company);
    setEmail(client.email);
    setPhone(client.phone ?? '');
    setStatus(client.status);
    setPaymentTermsDays(String(client.paymentTermsDays));
    setHourlyRate(client.hourlyRate !== undefined ? String(client.hourlyRate) : '');
    setNotes(client.notes ?? '');
    setFormError('');
    setIsModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !company.trim() || !email.trim()) {
      setFormError('Client contact name, company, and email are required.');
      return;
    }
    if (!email.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }
    const parsedTerms = Math.max(0, Math.min(180, Number(paymentTermsDays) || 14));
    const parsedRate = hourlyRate.trim() ? Math.max(0, Number(hourlyRate) || 0) : 0;
    const now = new Date().toISOString();

    const record: ClientRecord = editingClient
      ? {
          ...editingClient,
          name: name.trim(),
          company: company.trim(),
          email: email.trim(),
          phone: phone.trim(),
          status,
          paymentTermsDays: parsedTerms,
          hourlyRate: parsedRate,
          notes: notes.trim(),
          updatedAt: now,
        }
      : {
          id: `cli_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          ownerId: settings.uid,
          name: name.trim(),
          company: company.trim(),
          email: email.trim(),
          phone: phone.trim(),
          status,
          paymentTermsDays: parsedTerms,
          hourlyRate: parsedRate,
          portalToken: generatePortalToken(24),
          notes: notes.trim(),
          createdAt: now,
          updatedAt: now,
        };

    await onSaveClient(record, !editingClient);
    setIsModalOpen(false);
  }

  function handleCopyPortalLink(token: string) {
    const url = `${window.location.origin}/?portal=${token}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedToken(token);
    setTimeout(() => setCopiedToken((curr) => (curr === token ? null : curr)), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Clients</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage client contacts, payment terms, and shareable file portals.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Client
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clients by name, company, or email..."
            aria-label="Search clients"
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto" role="group" aria-label="Filter clients by status">
          {(['all', 'active', 'retainer', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Clients Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredClients.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-900">No clients match your filter</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Add a client record to start issuing invoices and sharing deliverables.
            </p>
            <button
              type="button"
              onClick={openNewModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Client
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Company & Contact</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Terms</th>
                  <th className="py-3 px-4 text-right">Total Billed</th>
                  <th className="py-3 px-4 text-right">Outstanding</th>
                  <th className="py-3 px-4 text-right">Portal & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredClients.map((client) => {
                  const fin = clientFinancials.get(client.id) ?? { billed: 0, outstanding: 0, count: 0 };
                  return (
                    <tr key={client.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900">{client.company}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {client.name} · {client.email}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-medium capitalize ${
                            client.status === 'retainer'
                              ? 'text-blue-700'
                              : client.status === 'active'
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {client.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono-num text-xs text-slate-600">
                        Net {client.paymentTermsDays}d
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-slate-900 font-medium">
                        {formatCurrency(fin.billed, settings.currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num">
                        <span className={fin.outstanding > 0 ? 'text-amber-700 font-medium' : 'text-slate-500'}>
                          {formatCurrency(fin.outstanding, settings.currency)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyPortalLink(client.portalToken)}
                            aria-label={`Copy portal link for ${client.company}`}
                            title="Copy portal link"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                          >
                            {copiedToken === client.portalToken ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Portal Link
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPortal(client.portalToken)}
                            aria-label={`Open client portal for ${client.company}`}
                            title="Open client portal"
                            className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(client)}
                            aria-label={`Edit ${client.company}`}
                            title="Edit client"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteClient(client.id)}
                            aria-label={`Delete ${client.company}`}
                            title="Delete client"
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Client Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="client-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 id="client-modal-title" className="text-base font-semibold text-slate-900">
                {editingClient ? 'Edit Client' : 'Add New Client'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close client dialog"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="client-company" className="block text-xs font-medium text-slate-700 mb-1">
                    Company Name
                  </label>
                  <input
                    id="client-company"
                    type="text"
                    required
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Acme Robotics"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="client-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Primary Contact
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="client-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Billing Email
                  </label>
                  <input
                    id="client-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="billing@acme.io"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="client-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Phone (optional)
                  </label>
                  <input
                    id="client-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (415) 555-0142"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="client-status" className="block text-xs font-medium text-slate-700 mb-1">
                    Relationship Status
                  </label>
                  <select
                    id="client-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ClientStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="active">Active</option>
                    <option value="retainer">Retainer</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="client-terms" className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Terms (days)
                  </label>
                  <input
                    id="client-terms"
                    type="number"
                    min={0}
                    max={180}
                    value={paymentTermsDays}
                    onChange={(e) => setPaymentTermsDays(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="client-rate" className="block text-xs font-medium text-slate-700 mb-1">
                    Hourly Rate
                  </label>
                  <input
                    id="client-rate"
                    type="number"
                    min={0}
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="client-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Engagement Summary / Portal Subtitle
                </label>
                <textarea
                  id="client-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Scope, project deliverables, or billing instructions..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  {editingClient ? 'Save Changes' : 'Create Client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
