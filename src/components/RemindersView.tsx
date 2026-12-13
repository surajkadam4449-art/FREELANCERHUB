import React, { useMemo, useState } from 'react';
import { BellRing, CheckCircle2, Mail, Play, Save } from 'lucide-react';
import {
  evaluateAutomatedReminders,
  formatCurrency,
  getTodayIsoDate,
  renderReminderTemplate,
} from '../lib/domain';
import type {
  ClientRecord,
  InvoiceRecord,
  ReminderLogRecord,
  UserWorkspaceSettings,
} from '../types/freelancer';

interface RemindersViewProps {
  clients: ClientRecord[];
  invoices: InvoiceRecord[];
  reminderLogs: ReminderLogRecord[];
  settings: UserWorkspaceSettings;
  onSaveSettings: (next: UserWorkspaceSettings) => Promise<void> | void;
  onRunSweep: () => Promise<number> | number;
}

export function RemindersView({
  clients,
  invoices,
  reminderLogs,
  settings,
  onSaveSettings,
  onRunSweep,
}: RemindersViewProps) {
  const [enabled, setEnabled] = useState(settings.reminderEnabled);
  const [daysBefore, setDaysBefore] = useState(String(settings.reminderDaysBefore));
  const [after7, setAfter7] = useState(settings.reminderDaysAfter.includes(7));
  const [after14, setAfter14] = useState(settings.reminderDaysAfter.includes(14));
  const [subject, setSubject] = useState(settings.reminderTemplateSubject);
  const [body, setBody] = useState(settings.reminderTemplateBody);
  const [savedBanner, setSavedBanner] = useState(false);
  const [sweepResult, setSweepResult] = useState<string | null>(null);

  const todayIso = getTodayIsoDate();

  const pendingDispatches = useMemo(
    () =>
      evaluateAutomatedReminders(
        invoices,
        clients,
        {
          ...settings,
          reminderEnabled: enabled,
          reminderDaysBefore: Math.max(0, Number(daysBefore) || 0),
          reminderDaysAfter: [...(after7 ? [7] : []), ...(after14 ? [14] : [])],
          reminderTemplateSubject: subject,
          reminderTemplateBody: body,
        },
        reminderLogs,
        todayIso,
      ),
    [invoices, clients, settings, enabled, daysBefore, after7, after14, subject, body, reminderLogs, todayIso],
  );

  const previewSample = useMemo(() => {
    const sampleInv = invoices.find((i) => i.status !== 'paid') ?? invoices[0];
    const vars = {
      clientName: sampleInv?.clientName ?? 'Elena Vance',
      invoiceNumber: sampleInv?.invoiceNumber ?? 'INV-2026-1047',
      amount: formatCurrency(sampleInv?.totalAmount ?? 4719.75, settings.currency),
      dueDate: sampleInv?.dueDate ?? todayIso,
      studioName: settings.studioName,
    };
    return {
      subject: renderReminderTemplate(subject, vars),
      body: renderReminderTemplate(body, vars),
    };
  }, [invoices, settings.currency, settings.studioName, subject, body, todayIso]);

  const sortedLogs = useMemo(
    () => [...reminderLogs].sort((a, b) => b.sentAt.localeCompare(a.sentAt)),
    [reminderLogs],
  );

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    const daysAfterArr: number[] = [];
    if (after7) daysAfterArr.push(7);
    if (after14) daysAfterArr.push(14);

    await onSaveSettings({
      ...settings,
      reminderEnabled: enabled,
      reminderDaysBefore: Math.max(0, Math.min(60, Number(daysBefore) || 0)),
      reminderDaysAfter: daysAfterArr,
      reminderTemplateSubject: subject.trim() || settings.reminderTemplateSubject,
      reminderTemplateBody: body.trim() || settings.reminderTemplateBody,
      updatedAt: new Date().toISOString(),
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  }

  async function handleTriggerSweep() {
    const count = await onRunSweep();
    setSweepResult(
      count > 0
        ? `Dispatched ${count} automated payment reminder${count > 1 ? 's' : ''} and updated invoice logs.`
        : 'All eligible open invoices have already been reminded today.',
    );
    setTimeout(() => setSweepResult(null), 5000);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Automated Payment Reminders</h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure reminder triggers before due dates and on overdue milestones.
          </p>
        </div>
        <button
          type="button"
          onClick={handleTriggerSweep}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4" />
          Run Reminder Sweep ({pendingDispatches.length} ready)
        </button>
      </div>

      {sweepResult && (
        <div
          role="status"
          className="flex items-center gap-2 p-3.5 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{sweepResult}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Schedule & Template Rules */}
        <form onSubmit={handleSaveConfig} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Schedule & Message Rules</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Supports Vercel Cron daily sweeps and manual runs.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>Automation Enabled</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="rem-before" className="block text-xs font-medium text-slate-700 mb-1">
                Upcoming Notice (days before)
              </label>
              <input
                id="rem-before"
                type="number"
                min={0}
                max={30}
                value={daysBefore}
                onChange={(e) => setDaysBefore(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <label className="flex items-center gap-2.5 pt-5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={after7}
                onChange={(e) => setAfter7(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600"
              />
              <span>7 days overdue</span>
            </label>
            <label className="flex items-center gap-2.5 pt-5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={after14}
                onChange={(e) => setAfter14(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600"
              />
              <span>14 days overdue</span>
            </label>
          </div>

          <div>
            <label htmlFor="rem-subject" className="block text-xs font-medium text-slate-700 mb-1">
              Email Subject Template
            </label>
            <input
              id="rem-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="rem-body" className="block text-xs font-medium text-slate-700 mb-1">
              Message Body Template
            </label>
            <textarea
              id="rem-body"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <p className="text-xs text-slate-400 mt-1.5 font-mono-num">
              Variables: {'{{clientName}}'}, {'{{invoiceNumber}}'}, {'{{amount}}'}, {'{{dueDate}}'}, {'{{studioName}}'}
            </p>
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedBanner ? (
              <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Reminder rules saved
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <Save className="w-4 h-4" />
              Save Rules
            </button>
          </div>
        </form>

        {/* Live Preview & Ready Queue */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-3">
              <Mail className="w-4 h-4 text-slate-500" />
              <h2 className="text-base font-semibold text-slate-900">Rendered Email Preview</h2>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-sm">
              <p className="font-semibold text-slate-900">{previewSample.subject}</p>
              <p className="text-slate-600 leading-relaxed">{previewSample.body}</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-slate-900">Eligible Queue Today</h2>
              <span className="font-mono-num text-xs font-semibold text-slate-500">
                {pendingDispatches.length} invoice(s)
              </span>
            </div>
            {pendingDispatches.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">
                No invoices currently require an automated reminder sweep.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {pendingDispatches.map((d) => (
                  <li key={d.invoice.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900">
                        {d.invoice.invoiceNumber} · {d.client.company}
                      </p>
                      <p className="text-xs text-slate-500">
                        {d.client.email} · Rule: {d.ruleType.replace('_', ' ')}
                      </p>
                    </div>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {formatCurrency(d.invoice.totalAmount, settings.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Reminder Dispatch Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Reminder Dispatch History</h2>
            <p className="text-xs text-slate-500 mt-0.5">Immutable audit log of sent payment follow-ups</p>
          </div>
          <span className="font-mono-num text-xs text-slate-500">{sortedLogs.length} total</span>
        </div>

        {sortedLogs.length === 0 ? (
          <div className="py-10 text-center">
            <BellRing className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <p className="text-sm text-slate-500">No reminders dispatched yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4">Trigger</th>
                  <th className="py-3 px-4">Subject</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sortedLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-500 whitespace-nowrap">
                      {log.sentAt.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs font-semibold text-slate-900">
                      {log.invoiceNumber}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{log.clientName}</p>
                      <p className="text-xs text-slate-500">{log.recipientEmail}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 capitalize">
                      {log.ruleType.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-md truncate">{log.subject}</td>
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
