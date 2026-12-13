import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  Plus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildMonthlyRevenueSeries,
  computeEffectiveInvoiceStatus,
  computeRevenueMetrics,
  formatCurrency,
  formatFileSize,
  getTodayIsoDate,
} from '../lib/domain';
import type {
  ClientRecord,
  InvoiceRecord,
  PortalFileRecord,
  UserWorkspaceSettings,
} from '../types/freelancer';
import type { WorkspaceTab } from './Sidebar';

interface DashboardViewProps {
  clients: ClientRecord[];
  invoices: InvoiceRecord[];
  portalFiles: PortalFileRecord[];
  settings: UserWorkspaceSettings;
  onNavigate: (tab: WorkspaceTab) => void;
  onCreateInvoice: () => void;
  onSendReminder: (invoiceId: string) => void;
  onMarkPaid: (invoiceId: string) => void;
}

export function DashboardView({
  clients,
  invoices,
  portalFiles,
  settings,
  onNavigate,
  onCreateInvoice,
  onSendReminder,
  onMarkPaid,
}: DashboardViewProps) {
  const [rangeMonths, setRangeMonths] = useState<6 | 12>(6);
  const todayIso = getTodayIsoDate();

  const metrics = useMemo(
    () => computeRevenueMetrics(invoices, clients, todayIso),
    [invoices, clients, todayIso],
  );

  const chartSeries = useMemo(
    () => buildMonthlyRevenueSeries(invoices, rangeMonths, todayIso),
    [invoices, rangeMonths, todayIso],
  );

  const actionQueue = useMemo(() => {
    return invoices
      .map((inv) => ({
        ...inv,
        effectiveStatus: computeEffectiveInvoiceStatus(inv, todayIso),
      }))
      .filter((inv) => inv.effectiveStatus === 'overdue' || inv.effectiveStatus === 'sent')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 5);
  }, [invoices, todayIso]);

  const recentFiles = useMemo(() => {
    return [...portalFiles]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 4);
  }, [portalFiles]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Revenue Overview</h1>
          <p className="text-sm text-slate-500 mt-1">
            Cashflow performance, outstanding receivables, and client portal activity.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('reminders')}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Reminder Rules
          </button>
          <button
            type="button"
            onClick={onCreateInvoice}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Invoice
          </button>
        </div>
      </div>

      {/* 4-column KPI Strip */}
      <section aria-label="Revenue key metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Collected Revenue</p>
          <p className="text-2xl font-bold text-slate-900 font-mono-num mt-2" data-testid="kpi-collected">
            {formatCurrency(metrics.totalCollected, settings.currency)}
          </p>
          <p className="text-xs text-emerald-700 font-medium mt-2 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{metrics.collectionRate}% collection rate</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Outstanding Receivables</p>
          <p className="text-2xl font-bold text-slate-900 font-mono-num mt-2" data-testid="kpi-outstanding">
            {formatCurrency(metrics.outstandingBalance, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Avg invoice {formatCurrency(metrics.averageInvoiceValue, settings.currency)}</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Overdue Balance</p>
          <p
            className={`text-2xl font-bold font-mono-num mt-2 ${
              metrics.overdueBalance > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
            data-testid="kpi-overdue"
          >
            {formatCurrency(metrics.overdueBalance, settings.currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2 flex items-center gap-1">
            <AlertCircle
              className={`w-3.5 h-3.5 shrink-0 ${
                metrics.overdueBalance > 0 ? 'text-red-600' : 'text-slate-400'
              }`}
            />
            <span>
              {actionQueue.filter((i) => i.effectiveStatus === 'overdue').length} overdue invoice(s)
            </span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Clients</p>
          <p className="text-2xl font-bold text-slate-900 font-mono-num mt-2" data-testid="kpi-clients">
            {metrics.activeClientsCount}
          </p>
          <p className="text-xs text-slate-500 mt-2 flex items-center gap-1">
            <FolderOpen className="w-3.5 h-3.5 shrink-0" />
            <span>{portalFiles.length} shared portal files</span>
          </p>
        </div>
      </section>

      {/* Chart + Action Queue Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monthly Invoiced vs. Collected</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Track billed volume against settled payments ({settings.currency})
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Chart range">
              <button
                type="button"
                onClick={() => setRangeMonths(6)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  rangeMonths === 6 ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                6 Months
              </button>
              <button
                type="button"
                onClick={() => setRangeMonths(12)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  rangeMonths === 12 ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                12 Months
              </button>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0), settings.currency)}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="invoiced" name="Invoiced" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="collected" name="Collected" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Payment Follow-up Queue */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Payment Follow-Ups</h2>
              <p className="text-xs text-slate-500 mt-0.5">Open & overdue invoices</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap"
            >
              View all
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {actionQueue.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mb-2" />
              <p className="text-sm font-medium text-slate-900">All invoices settled</p>
              <p className="text-xs text-slate-500 mt-1">No overdue or unpaid invoices right now.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {actionQueue.map((inv) => {
                const isOverdue = inv.effectiveStatus === 'overdue';
                return (
                  <div key={inv.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{inv.clientCompany}</p>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono-num truncate">
                          {inv.invoiceNumber} · Due {inv.dueDate}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold text-slate-900 font-mono-num">
                          {formatCurrency(inv.totalAmount, settings.currency)}
                        </p>
                        <p
                          className={`text-xs font-medium mt-0.5 ${
                            isOverdue ? 'text-red-600' : 'text-amber-700'
                          }`}
                        >
                          {isOverdue ? 'Overdue' : 'Awaiting payment'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-2.5">
                      <button
                        type="button"
                        onClick={() => onSendReminder(inv.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        <BellRing className="w-3 h-3" />
                        Send Reminder
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarkPaid(inv.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Mark Paid
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Client Portal Deliverables */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Portal Deliverables</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest contracts, specs, and assets shared across client portals
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('portals')}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap"
          >
            Manage portals
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentFiles.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No files shared yet. Visit Client Portals to share deliverables with a client.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="pb-3 pr-4">File Name</th>
                  <th className="pb-3 pr-4">Category</th>
                  <th className="pb-3 pr-4">Uploaded By</th>
                  <th className="pb-3 pr-4 text-right">Size</th>
                  <th className="pb-3 text-right">Shared Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentFiles.map((file) => (
                  <tr key={file.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      <span className="inline-flex items-center gap-2">
                        <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="truncate max-w-xs">{file.fileName}</span>
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-slate-600 capitalize">{file.category.replace('_', ' ')}</td>
                    <td className="py-3 pr-4 text-slate-600 capitalize">{file.uploadedBy}</td>
                    <td className="py-3 pr-4 text-right font-mono-num text-slate-600">
                      {formatFileSize(file.sizeBytes)}
                    </td>
                    <td className="py-3 text-right font-mono-num text-slate-500">
                      {file.createdAt.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
