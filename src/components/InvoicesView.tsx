import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateInvoiceTotals,
  computeEffectiveInvoiceStatus,
  formatCurrency,
  getTodayIsoDate,
} from '../lib/domain';
import type {
  ClientRecord,
  InvoiceLineItem,
  InvoiceRecord,
  InvoiceStatus,
  UserWorkspaceSettings,
} from '../types/freelancer';

interface InvoicesViewProps {
  clients: ClientRecord[];
  invoices: InvoiceRecord[];
  settings: UserWorkspaceSettings;
  onSaveInvoice: (invoice: InvoiceRecord, isNew: boolean) => Promise<void> | void;
  onDeleteInvoice: (invoiceId: string) => Promise<void> | void;
  onMarkPaid: (invoiceId: string) => Promise<void> | void;
  onSendReminder: (invoiceId: string) => Promise<void> | void;
  initialOpenCreate?: boolean;
  onConsumeOpenCreate?: () => void;
}

export function InvoicesView({
  clients,
  invoices,
  settings,
  onSaveInvoice,
  onDeleteInvoice,
  onMarkPaid,
  onSendReminder,
  initialOpenCreate,
  onConsumeOpenCreate,
}: InvoicesViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [isModalOpen, setIsModalOpen] = useState(Boolean(initialOpenCreate));
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceRecord | null>(null);

  const todayIso = getTodayIsoDate();

  // Form state
  const [clientId, setClientId] = useState(clients[0]?.id ?? '');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<InvoiceStatus>('sent');
  const [issueDate, setIssueDate] = useState(todayIso);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + (settings.defaultPaymentTermsDays || 14));
    return d.toISOString().slice(0, 10);
  });
  const [taxRate, setTaxRate] = useState(String(settings.defaultTaxRate));
  const [notes, setNotes] = useState('');
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([
    { id: 'li_new_1', description: '', quantity: 1, unitPrice: 0 },
  ]);
  const [formError, setFormError] = useState('');

  React.useEffect(() => {
    if (initialOpenCreate) {
      openCreateModal();
      onConsumeOpenCreate?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOpenCreate]);

  function generateNextInvoiceNumber(): string {
    const year = todayIso.slice(0, 4);
    const maxSeq = invoices.reduce((max, inv) => {
      const m = inv.invoiceNumber.match(/(\d+)$/);
      const num = m ? Number(m[1]) : 1040;
      return Math.max(max, num);
    }, 1048);
    return `INV-${year}-${maxSeq + 1}`;
  }

  function openCreateModal() {
    setEditingInvoice(null);
    const defaultClient = clients[0];
    setClientId(defaultClient?.id ?? '');
    setInvoiceNumber(generateNextInvoiceNumber());
    setTitle('');
    setStatus('sent');
    setIssueDate(todayIso);
    const due = new Date();
    due.setDate(due.getDate() + (defaultClient?.paymentTermsDays ?? settings.defaultPaymentTermsDays ?? 14));
    setDueDate(due.toISOString().slice(0, 10));
    setTaxRate(String(settings.defaultTaxRate));
    setNotes('');
    setLineItems([{ id: `li_${Date.now()}`, description: '', quantity: 1, unitPrice: 0 }]);
    setFormError('');
    setIsModalOpen(true);
  }

  function openEditModal(inv: InvoiceRecord) {
    setEditingInvoice(inv);
    setClientId(inv.clientId);
    setInvoiceNumber(inv.invoiceNumber);
    setTitle(inv.title);
    setStatus(inv.status);
    setIssueDate(inv.issueDate);
    setDueDate(inv.dueDate);
    setTaxRate(String(inv.taxRate));
    setNotes(inv.notes ?? '');
    setLineItems(inv.lineItems.length ? inv.lineItems : [{ id: `li_${Date.now()}`, description: '', quantity: 1, unitPrice: 0 }]);
    setFormError('');
    setIsModalOpen(true);
  }

  const liveTotals = useMemo(
    () => calculateInvoiceTotals(lineItems, Number(taxRate) || 0),
    [lineItems, taxRate],
  );

  const enrichedInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices
      .map((inv) => ({
        ...inv,
        effectiveStatus: computeEffectiveInvoiceStatus(inv, todayIso),
      }))
      .filter((inv) => {
        if (statusFilter !== 'all' && inv.effectiveStatus !== statusFilter) return false;
        if (!q) return true;
        return (
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.title.toLowerCase().includes(q) ||
          inv.clientCompany.toLowerCase().includes(q) ||
          inv.clientName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  }, [invoices, search, statusFilter, todayIso]);

  function handleLineItemChange(idx: number, field: keyof InvoiceLineItem, value: string) {
    setLineItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === 'description') return { ...item, description: value };
        const num = Number(value);
        return { ...item, [field]: Number.isFinite(num) && num >= 0 ? num : 0 };
      }),
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = clients.find((c) => c.id === clientId);
    if (!client) {
      setFormError('Please select a valid client before creating an invoice.');
      return;
    }
    if (!invoiceNumber.trim() || !title.trim()) {
      setFormError('Invoice number and project title are required.');
      return;
    }
    const cleanItems = lineItems.filter((li) => li.description.trim().length > 0);
    if (cleanItems.length === 0) {
      setFormError('Add at least one line item with a description.');
      return;
    }

    const parsedTax = Math.max(0, Math.min(100, Number(taxRate) || 0));
    const totals = calculateInvoiceTotals(cleanItems, parsedTax);
    const now = new Date().toISOString();

    const record: InvoiceRecord = editingInvoice
      ? {
          ...editingInvoice,
          clientId: client.id,
          clientName: client.name,
          clientCompany: client.company,
          invoiceNumber: invoiceNumber.trim(),
          title: title.trim(),
          status,
          issueDate,
          dueDate,
          paidDate: status === 'paid' ? editingInvoice.paidDate ?? todayIso : undefined,
          subtotal: totals.subtotal,
          taxRate: parsedTax,
          taxAmount: totals.taxAmount,
          totalAmount: totals.totalAmount,
          lineItems: cleanItems,
          notes: notes.trim(),
          updatedAt: now,
        }
      : {
          id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          ownerId: settings.uid,
          clientId: client.id,
          clientName: client.name,
          clientCompany: client.company,
          invoiceNumber: invoiceNumber.trim(),
          title: title.trim(),
          status,
          issueDate,
          dueDate,
          ...(status === 'paid' ? { paidDate: todayIso } : {}),
          subtotal: totals.subtotal,
          taxRate: parsedTax,
          taxAmount: totals.taxAmount,
          totalAmount: totals.totalAmount,
          lineItems: cleanItems,
          reminderCount: 0,
          notes: notes.trim(),
          createdAt: now,
          updatedAt: now,
        };

    await onSaveInvoice(record, !editingInvoice);
    setIsModalOpen(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Invoices</h1>
          <p className="text-sm text-slate-500 mt-1">
            Issue itemized invoices, record payments, and dispatch client reminders.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          disabled={clients.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          New Invoice
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice #, client, or project..."
            aria-label="Search invoices"
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start md:self-auto" role="group" aria-label="Filter invoices by status">
          {(['all', 'paid', 'sent', 'overdue', 'draft'] as const).map((st) => (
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

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {enrichedInvoices.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-900">No invoices found</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Create an invoice to track receivables and enable automated payment reminders.
            </p>
            {clients.length > 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                <Plus className="w-3.5 h-3.5" />
                Create First Invoice
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {enrichedInvoices.map((inv) => {
                  const st = inv.effectiveStatus;
                  const statusColor =
                    st === 'paid'
                      ? 'text-emerald-700'
                      : st === 'overdue'
                        ? 'text-red-600'
                        : st === 'sent'
                          ? 'text-amber-700'
                          : 'text-slate-500';

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4">
                        <p className="font-mono-num font-semibold text-slate-900 text-xs">{inv.invoiceNumber}</p>
                        <p className="text-sm text-slate-700 mt-0.5">{inv.title}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{inv.clientCompany}</p>
                        <p className="text-xs text-slate-500">{inv.clientName}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`text-xs font-semibold capitalize ${statusColor}`}>{st}</span>
                        {inv.reminderCount > 0 && st !== 'paid' && (
                          <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
                            {inv.reminderCount} reminder{inv.reminderCount > 1 ? 's' : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono-num text-xs text-slate-600">{inv.dueDate}</td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-slate-900">
                        {formatCurrency(inv.totalAmount, settings.currency)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewInvoice(inv)}
                            aria-label={`Preview ${inv.invoiceNumber}`}
                            title="Preview & print invoice"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {st !== 'paid' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onSendReminder(inv.id)}
                                aria-label={`Send reminder for ${inv.invoiceNumber}`}
                                title="Send payment reminder"
                                className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-md"
                              >
                                <BellRing className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onMarkPaid(inv.id)}
                                aria-label={`Mark ${inv.invoiceNumber} paid`}
                                title="Mark as paid"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Mark Paid
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(inv)}
                                aria-label={`Edit ${inv.invoiceNumber}`}
                                title="Edit invoice"
                                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteInvoice(inv.id)}
                            aria-label={`Delete ${inv.invoiceNumber}`}
                            title="Delete invoice"
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md"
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

      {/* Create / Edit Invoice Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 id="invoice-modal-title" className="text-base font-semibold text-slate-900">
                {editingInvoice ? `Edit ${editingInvoice.invoiceNumber}` : 'Create New Invoice'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close invoice dialog"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {formError && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="inv-client" className="block text-xs font-medium text-slate-700 mb-1">
                    Client
                  </label>
                  <select
                    id="inv-client"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    disabled={Boolean(editingInvoice)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company} ({c.name})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="inv-number" className="block text-xs font-medium text-slate-700 mb-1">
                    Invoice Number
                  </label>
                  <input
                    id="inv-number"
                    type="text"
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="inv-title" className="block text-xs font-medium text-slate-700 mb-1">
                    Project / Deliverable Title
                  </label>
                  <input
                    id="inv-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Q4 Product Design Retainer"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="inv-status" className="block text-xs font-medium text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    id="inv-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="draft">Draft</option>
                    <option value="sent">Sent</option>
                    <option value="overdue">Overdue</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="inv-issue" className="block text-xs font-medium text-slate-700 mb-1">
                    Issue Date
                  </label>
                  <input
                    id="inv-issue"
                    type="date"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="inv-due" className="block text-xs font-medium text-slate-700 mb-1">
                    Due Date
                  </label>
                  <input
                    id="inv-due"
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="inv-tax" className="block text-xs font-medium text-slate-700 mb-1">
                    Tax Rate (%)
                  </label>
                  <input
                    id="inv-tax"
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700">Line Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLineItems((prev) => [
                        ...prev,
                        { id: `li_${Date.now()}_${prev.length}`, description: '', quantity: 1, unitPrice: 0 },
                      ])
                    }
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Line Item
                  </button>
                </div>

                <div className="space-y-2">
                  {lineItems.map((item, idx) => (
                    <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Service description"
                        aria-label={`Line item ${idx + 1} description`}
                        value={item.description}
                        onChange={(e) => handleLineItemChange(idx, 'description', e.target.value)}
                        className="col-span-6 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        aria-label={`Line item ${idx + 1} quantity`}
                        value={item.quantity}
                        onChange={(e) => handleLineItemChange(idx, 'quantity', e.target.value)}
                        className="col-span-2 px-2.5 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        aria-label={`Line item ${idx + 1} unit price`}
                        value={item.unitPrice}
                        onChange={(e) => handleLineItemChange(idx, 'unitPrice', e.target.value)}
                        className="col-span-3 px-2.5 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        disabled={lineItems.length <= 1}
                        onClick={() => setLineItems((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove line item ${idx + 1}`}
                        className="col-span-1 p-2 text-slate-400 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totals Summary */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col items-end space-y-1 text-sm">
                <div className="flex items-center justify-between w-56 text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono-num">{formatCurrency(liveTotals.subtotal, settings.currency)}</span>
                </div>
                <div className="flex items-center justify-between w-56 text-slate-600">
                  <span>Tax ({Number(taxRate) || 0}%)</span>
                  <span className="font-mono-num">{formatCurrency(liveTotals.taxAmount, settings.currency)}</span>
                </div>
                <div className="flex items-center justify-between w-56 font-semibold text-slate-900 pt-1.5 border-t border-slate-200">
                  <span>Total</span>
                  <span className="font-mono-num text-base">
                    {formatCurrency(liveTotals.totalAmount, settings.currency)}
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="inv-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Notes / Payment Instructions
                </label>
                <textarea
                  id="inv-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ACH / wire instructions or milestone notes..."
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
                  {editingInvoice ? 'Save Invoice' : 'Create Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Invoice Preview Modal */}
      {previewInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-inv-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 no-print">
              <h2 id="preview-inv-title" className="text-base font-semibold text-slate-900">
                Invoice Preview · {previewInvoice.invoiceNumber}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  aria-label="Close invoice preview"
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-8">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-lg font-bold text-slate-900 font-display">{settings.studioName}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {settings.ownerName} · {settings.ownerEmail}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Invoice</p>
                  <p className="text-lg font-bold font-mono-num text-slate-900">{previewInvoice.invoiceNumber}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 border-y border-slate-200 py-5 text-sm">
                <div>
                  <p className="text-xs font-medium text-slate-500">Billed To</p>
                  <p className="font-semibold text-slate-900 mt-1">{previewInvoice.clientCompany}</p>
                  <p className="text-slate-600">{previewInvoice.clientName}</p>
                </div>
                <div className="text-right space-y-1">
                  <p className="text-xs text-slate-500">
                    Issue Date: <span className="font-mono-num text-slate-900">{previewInvoice.issueDate}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Due Date: <span className="font-mono-num text-slate-900">{previewInvoice.dueDate}</span>
                  </p>
                  <p className="text-xs text-slate-500 capitalize">
                    Status:{' '}
                    <span className="font-semibold text-slate-900">
                      {computeEffectiveInvoiceStatus(previewInvoice, todayIso)}
                    </span>
                  </p>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="pb-2">Description</th>
                    <th className="pb-2 text-right">Qty</th>
                    <th className="pb-2 text-right">Unit Price</th>
                    <th className="pb-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewInvoice.lineItems.map((li) => (
                    <tr key={li.id}>
                      <td className="py-3 text-slate-900">{li.description}</td>
                      <td className="py-3 text-right font-mono-num text-slate-600">{li.quantity}</td>
                      <td className="py-3 text-right font-mono-num text-slate-600">
                        {formatCurrency(li.unitPrice, settings.currency)}
                      </td>
                      <td className="py-3 text-right font-mono-num font-medium text-slate-900">
                        {formatCurrency(li.quantity * li.unitPrice, settings.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex flex-col items-end space-y-1 text-sm border-t border-slate-200 pt-4">
                <div className="flex justify-between w-56 text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono-num">{formatCurrency(previewInvoice.subtotal, settings.currency)}</span>
                </div>
                <div className="flex justify-between w-56 text-slate-600">
                  <span>Tax ({previewInvoice.taxRate}%)</span>
                  <span className="font-mono-num">{formatCurrency(previewInvoice.taxAmount, settings.currency)}</span>
                </div>
                <div className="flex justify-between w-56 text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                  <span>Amount Due</span>
                  <span className="font-mono-num">{formatCurrency(previewInvoice.totalAmount, settings.currency)}</span>
                </div>
              </div>

              {previewInvoice.notes && (
                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <p className="font-semibold text-slate-800 mb-1">Notes</p>
                  <p>{previewInvoice.notes}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
