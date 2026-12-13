import type {
  ClientRecord,
  CurrencyCode,
  InvoiceLineItem,
  InvoiceRecord,
  InvoiceStatus,
  MonthlyRevenuePoint,
  ReminderLogRecord,
  ReminderRuleType,
  RevenueMetrics,
  UserWorkspaceSettings,
} from '../types/freelancer';

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateInvoiceTotals(
  lineItems: InvoiceLineItem[],
  taxRate: number,
): { subtotal: number; taxAmount: number; totalAmount: number } {
  const safeTaxRate = Math.max(0, Math.min(100, Number.isFinite(taxRate) ? taxRate : 0));
  const subtotal = roundCurrency(
    lineItems.reduce((sum, item) => {
      const qty = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0);
      const price = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
      return sum + qty * price;
    }, 0),
  );
  const taxAmount = roundCurrency(subtotal * (safeTaxRate / 100));
  const totalAmount = roundCurrency(subtotal + taxAmount);
  return { subtotal, taxAmount, totalAmount };
}

export function computeEffectiveInvoiceStatus(
  invoice: Pick<InvoiceRecord, 'status' | 'dueDate'>,
  todayIso: string,
): InvoiceStatus {
  if (invoice.status === 'paid' || invoice.status === 'draft') {
    return invoice.status;
  }
  if (invoice.dueDate && invoice.dueDate < todayIso) {
    return 'overdue';
  }
  return invoice.status;
}

export function computeRevenueMetrics(
  invoices: InvoiceRecord[],
  clients: ClientRecord[],
  todayIso: string,
): RevenueMetrics {
  let totalCollected = 0;
  let outstandingBalance = 0;
  let overdueBalance = 0;
  let totalBilled = 0;
  let billedCount = 0;

  for (const inv of invoices) {
    const effectiveStatus = computeEffectiveInvoiceStatus(inv, todayIso);
    const amount = roundCurrency(inv.totalAmount);

    if (effectiveStatus === 'draft') continue;

    totalBilled = roundCurrency(totalBilled + amount);
    billedCount += 1;

    if (effectiveStatus === 'paid') {
      totalCollected = roundCurrency(totalCollected + amount);
    } else if (effectiveStatus === 'overdue') {
      outstandingBalance = roundCurrency(outstandingBalance + amount);
      overdueBalance = roundCurrency(overdueBalance + amount);
    } else if (effectiveStatus === 'sent') {
      outstandingBalance = roundCurrency(outstandingBalance + amount);
    }
  }

  const activeClientsCount = clients.filter((c) => c.status !== 'archived').length;
  const collectionRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;
  const averageInvoiceValue = billedCount > 0 ? roundCurrency(totalBilled / billedCount) : 0;

  return {
    totalCollected,
    outstandingBalance,
    overdueBalance,
    activeClientsCount,
    collectionRate,
    averageInvoiceValue,
  };
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function buildMonthlyRevenueSeries(
  invoices: InvoiceRecord[],
  monthsCount: number,
  referenceDateIso: string,
): MonthlyRevenuePoint[] {
  const count = Math.max(1, Math.min(24, Math.floor(monthsCount)));
  const [refYearStr, refMonthStr] = referenceDateIso.split('-');
  const refYear = Number(refYearStr) || 2026;
  const refMonth = (Number(refMonthStr) || 1) - 1; // 0-indexed

  const buckets = new Map<string, MonthlyRevenuePoint>();
  const orderedKeys: string[] = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(refYear, refMonth - offset, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    const label = `${MONTH_NAMES[m]} '${String(y).slice(-2)}`;
    buckets.set(monthKey, { monthKey, label, collected: 0, invoiced: 0 });
    orderedKeys.push(monthKey);
  }

  for (const inv of invoices) {
    if (inv.status === 'draft') continue;
    const issueMonthKey = inv.issueDate.slice(0, 7);
    const issueBucket = buckets.get(issueMonthKey);
    if (issueBucket) {
      issueBucket.invoiced = roundCurrency(issueBucket.invoiced + inv.totalAmount);
    }

    if (inv.status === 'paid') {
      const paidMonthKey = (inv.paidDate || inv.issueDate).slice(0, 7);
      const paidBucket = buckets.get(paidMonthKey);
      if (paidBucket) {
        paidBucket.collected = roundCurrency(paidBucket.collected + inv.totalAmount);
      }
    }
  }

  return orderedKeys.map((k) => buckets.get(k)!);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const fromMs = Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`);
  const toMs = Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function renderReminderTemplate(
  template: string,
  vars: {
    clientName: string;
    invoiceNumber: string;
    amount: string;
    dueDate: string;
    studioName: string;
  },
): string {
  return template
    .replaceAll('{{clientName}}', vars.clientName)
    .replaceAll('{{invoiceNumber}}', vars.invoiceNumber)
    .replaceAll('{{amount}}', vars.amount)
    .replaceAll('{{dueDate}}', vars.dueDate)
    .replaceAll('{{studioName}}', vars.studioName);
}

export interface PlannedReminderDispatch {
  invoice: InvoiceRecord;
  client: ClientRecord;
  ruleType: ReminderRuleType;
  subject: string;
  messagePreview: string;
}

export function evaluateAutomatedReminders(
  invoices: InvoiceRecord[],
  clients: ClientRecord[],
  settings: Pick<
    UserWorkspaceSettings,
    | 'currency'
    | 'studioName'
    | 'reminderEnabled'
    | 'reminderDaysBefore'
    | 'reminderDaysAfter'
    | 'reminderTemplateSubject'
    | 'reminderTemplateBody'
  >,
  existingLogs: ReminderLogRecord[],
  todayIso: string,
): PlannedReminderDispatch[] {
  if (!settings.reminderEnabled) return [];

  const clientById = new Map(clients.map((c) => [c.id, c]));
  const sentTodaySet = new Set(
    existingLogs
      .filter((log) => log.sentAt.slice(0, 10) === todayIso)
      .map((log) => `${log.invoiceId}:${log.ruleType}`),
  );

  const dispatches: PlannedReminderDispatch[] = [];
  const afterThresholds = [...settings.reminderDaysAfter].sort((a, b) => b - a);

  for (const inv of invoices) {
    const effectiveStatus = computeEffectiveInvoiceStatus(inv, todayIso);
    if (effectiveStatus === 'paid' || effectiveStatus === 'draft') continue;

    const client = clientById.get(inv.clientId);
    if (!client || !client.email) continue;

    // daysFromDue: negative means before due date, 0 means due today, positive means overdue days
    const daysFromDue = diffDaysIso(inv.dueDate, todayIso);
    let matchedRule: ReminderRuleType | null = null;

    if (daysFromDue >= 14 && afterThresholds.includes(14)) {
      matchedRule = 'overdue_14';
    } else if (daysFromDue >= 7 && daysFromDue < 14 && afterThresholds.includes(7)) {
      matchedRule = 'overdue_7';
    } else if (daysFromDue > 0 && afterThresholds.some((d) => daysFromDue >= d)) {
      matchedRule = daysFromDue >= 14 ? 'overdue_14' : 'overdue_7';
    } else if (daysFromDue === 0) {
      matchedRule = 'due_today';
    } else if (daysFromDue < 0 && Math.abs(daysFromDue) <= settings.reminderDaysBefore) {
      matchedRule = 'upcoming';
    }

    if (!matchedRule) continue;
    if (sentTodaySet.has(`${inv.id}:${matchedRule}`)) continue;

    // Also skip if this invoice already received a reminder today under any rule
    const alreadyRemindedToday = inv.lastRemindedAt?.slice(0, 10) === todayIso;
    if (alreadyRemindedToday) continue;

    const vars = {
      clientName: client.name,
      invoiceNumber: inv.invoiceNumber,
      amount: formatCurrency(inv.totalAmount, settings.currency),
      dueDate: inv.dueDate,
      studioName: settings.studioName,
    };

    dispatches.push({
      invoice: inv,
      client,
      ruleType: matchedRule,
      subject: renderReminderTemplate(settings.reminderTemplateSubject, vars),
      messagePreview: renderReminderTemplate(settings.reminderTemplateBody, vars),
    });
  }

  return dispatches;
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'USD'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `$${safeAmount.toFixed(2)}`;
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** idx;
  return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}

export function generatePortalToken(length = 24): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const targetLen = Math.max(20, Math.min(64, length));
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(targetLen);
    globalThis.crypto.getRandomValues(arr);
    return Array.from(arr, (b) => alphabet[b % alphabet.length]).join('');
  }
  let out = '';
  for (let i = 0; i < targetLen; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

const VALID_CURRENCIES: readonly CurrencyCode[] = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'];

export function validateProfileSettings(input: {
  studioName: string;
  ownerName: string;
  ownerEmail: string;
  currency: string;
  defaultTaxRate: number;
  defaultPaymentTermsDays: number;
}): { valid: true; normalized: { studioName: string; ownerName: string; ownerEmail: string; currency: CurrencyCode; defaultTaxRate: number; defaultPaymentTermsDays: number } } | { valid: false; error: string } {
  const studioName = input.studioName.trim();
  const ownerName = input.ownerName.trim();
  const ownerEmail = input.ownerEmail.trim();

  if (!studioName || studioName.length > 120) {
    return { valid: false, error: 'Studio name must be between 1 and 120 characters.' };
  }
  if (!ownerName || ownerName.length > 120) {
    return { valid: false, error: 'Your full name must be between 1 and 120 characters.' };
  }
  if (!ownerEmail || !ownerEmail.includes('@') || ownerEmail.length > 160) {
    return { valid: false, error: 'Please enter a valid contact email address.' };
  }
  if (!VALID_CURRENCIES.includes(input.currency as CurrencyCode)) {
    return { valid: false, error: 'Please select a supported billing currency.' };
  }
  const tax = Number.isFinite(input.defaultTaxRate) ? input.defaultTaxRate : NaN;
  if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
    return { valid: false, error: 'Default tax rate must be between 0% and 100%.' };
  }
  const terms = Number.isFinite(input.defaultPaymentTermsDays) ? Math.round(input.defaultPaymentTermsDays) : NaN;
  if (!Number.isFinite(terms) || terms < 0 || terms > 180) {
    return { valid: false, error: 'Default payment terms must be between 0 and 180 days.' };
  }

  return {
    valid: true,
    normalized: {
      studioName,
      ownerName,
      ownerEmail,
      currency: input.currency as CurrencyCode,
      defaultTaxRate: roundCurrency(tax),
      defaultPaymentTermsDays: terms,
    },
  };
}

