import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyRevenueSeries,
  calculateInvoiceTotals,
  computeEffectiveInvoiceStatus,
  computeRevenueMetrics,
  evaluateAutomatedReminders,
  formatFileSize,
  generatePortalToken,
  isSafeHttpUrl,
  renderReminderTemplate,
  validateProfileSettings,
} from './domain';
import type { ClientRecord, InvoiceRecord, ReminderLogRecord, UserWorkspaceSettings } from '../types/freelancer';

test('calculateInvoiceTotals computes subtotal, tax, and total accurately', () => {
  const res = calculateInvoiceTotals(
    [
      { id: '1', description: 'Design sprint', quantity: 2, unitPrice: 1250 },
      { id: '2', description: 'API architecture', quantity: 10, unitPrice: 150.5 },
    ],
    10,
  );
  assert.equal(res.subtotal, 4005);
  assert.equal(res.taxAmount, 400.5);
  assert.equal(res.totalAmount, 4405.5);
});

test('computeEffectiveInvoiceStatus marks past-due sent invoices as overdue', () => {
  assert.equal(computeEffectiveInvoiceStatus({ status: 'sent', dueDate: '2026-12-01' }, '2026-12-12'), 'overdue');
  assert.equal(computeEffectiveInvoiceStatus({ status: 'sent', dueDate: '2026-12-20' }, '2026-12-12'), 'sent');
  assert.equal(computeEffectiveInvoiceStatus({ status: 'paid', dueDate: '2026-11-01' }, '2026-12-12'), 'paid');
  assert.equal(computeEffectiveInvoiceStatus({ status: 'draft', dueDate: '2026-11-01' }, '2026-12-12'), 'draft');
});

test('computeRevenueMetrics aggregates collected, outstanding, and overdue balances', () => {
  const clients: ClientRecord[] = [
    {
      id: 'c1',
      ownerId: 'u1',
      name: 'Alice',
      company: 'Acme',
      email: 'alice@acme.com',
      status: 'active',
      paymentTermsDays: 14,
      portalToken: 'token_12345678901234567890',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'c2',
      ownerId: 'u1',
      name: 'Bob',
      company: 'OldCo',
      email: 'bob@oldco.com',
      status: 'archived',
      paymentTermsDays: 30,
      portalToken: 'token_09876543210987654321',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];
  const invoices: InvoiceRecord[] = [
    {
      id: 'i1',
      ownerId: 'u1',
      clientId: 'c1',
      clientName: 'Alice',
      clientCompany: 'Acme',
      invoiceNumber: 'INV-101',
      title: 'Paid work',
      status: 'paid',
      issueDate: '2026-11-01',
      dueDate: '2026-11-15',
      paidDate: '2026-11-10',
      subtotal: 2000,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 2000,
      lineItems: [{ id: 'l1', description: 'Work', quantity: 1, unitPrice: 2000 }],
      reminderCount: 0,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-10T00:00:00Z',
    },
    {
      id: 'i2',
      ownerId: 'u1',
      clientId: 'c1',
      clientName: 'Alice',
      clientCompany: 'Acme',
      invoiceNumber: 'INV-102',
      title: 'Overdue work',
      status: 'sent',
      issueDate: '2026-11-20',
      dueDate: '2026-12-01',
      subtotal: 1000,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 1000,
      lineItems: [{ id: 'l2', description: 'Work', quantity: 1, unitPrice: 1000 }],
      reminderCount: 0,
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'i3',
      ownerId: 'u1',
      clientId: 'c1',
      clientName: 'Alice',
      clientCompany: 'Acme',
      invoiceNumber: 'INV-103',
      title: 'Draft work',
      status: 'draft',
      issueDate: '2026-12-10',
      dueDate: '2026-12-24',
      subtotal: 5000,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 5000,
      lineItems: [{ id: 'l3', description: 'Draft', quantity: 1, unitPrice: 5000 }],
      reminderCount: 0,
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    },
  ];

  const metrics = computeRevenueMetrics(invoices, clients, '2026-12-12');
  assert.equal(metrics.totalCollected, 2000);
  assert.equal(metrics.outstandingBalance, 1000);
  assert.equal(metrics.overdueBalance, 1000);
  assert.equal(metrics.activeClientsCount, 1);
  assert.equal(metrics.collectionRate, 67);
});

test('buildMonthlyRevenueSeries buckets invoiced and collected revenue chronologically', () => {
  const invoices: InvoiceRecord[] = [
    {
      id: 'i1',
      ownerId: 'u1',
      clientId: 'c1',
      clientName: 'Alice',
      clientCompany: 'Acme',
      invoiceNumber: 'INV-101',
      title: 'Oct Sprint',
      status: 'paid',
      issueDate: '2026-10-05',
      dueDate: '2026-10-19',
      paidDate: '2026-11-02',
      subtotal: 3200,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 3200,
      lineItems: [{ id: 'l1', description: 'Sprint', quantity: 1, unitPrice: 3200 }],
      reminderCount: 0,
      createdAt: '2026-10-05T00:00:00Z',
      updatedAt: '2026-11-02T00:00:00Z',
    },
  ];
  const series = buildMonthlyRevenueSeries(invoices, 3, '2026-12-12');
  assert.equal(series.length, 3);
  assert.equal(series[0].monthKey, '2026-10');
  assert.equal(series[0].invoiced, 3200);
  assert.equal(series[0].collected, 0);
  assert.equal(series[1].monthKey, '2026-11');
  assert.equal(series[1].collected, 3200);
});

test('evaluateAutomatedReminders dispatches eligible reminders and prevents same-day duplicates', () => {
  const clients: ClientRecord[] = [
    {
      id: 'c1',
      ownerId: 'u1',
      name: 'Maya',
      company: 'Northstar',
      email: 'maya@northstar.io',
      status: 'active',
      paymentTermsDays: 14,
      portalToken: 'token_12345678901234567890',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];
  const invoices: InvoiceRecord[] = [
    {
      id: 'i1',
      ownerId: 'u1',
      clientId: 'c1',
      clientName: 'Maya',
      clientCompany: 'Northstar',
      invoiceNumber: 'INV-201',
      title: 'Design system',
      status: 'sent',
      issueDate: '2026-11-10',
      dueDate: '2026-12-01',
      subtotal: 1800,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 1800,
      lineItems: [{ id: 'l1', description: 'Tokens', quantity: 1, unitPrice: 1800 }],
      reminderCount: 0,
      createdAt: '2026-11-10T00:00:00Z',
      updatedAt: '2026-11-10T00:00:00Z',
    },
  ];
  const settings: UserWorkspaceSettings = {
    uid: 'u1',
    studioName: 'Kinetix Studio',
    ownerName: 'Rohan',
    ownerEmail: 'rohan@kinetix.studio',
    currency: 'USD',
    defaultTaxRate: 0,
    defaultPaymentTermsDays: 14,
    reminderEnabled: true,
    reminderDaysBefore: 3,
    reminderDaysAfter: [7, 14],
    reminderTemplateSubject: 'Reminder: {{invoiceNumber}} from {{studioName}}',
    reminderTemplateBody: 'Hi {{clientName}}, {{invoiceNumber}} for {{amount}} was due {{dueDate}}.',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const firstRun = evaluateAutomatedReminders(invoices, clients, settings, [], '2026-12-12');
  assert.equal(firstRun.length, 1);
  assert.equal(firstRun[0].ruleType, 'overdue_7');
  assert.equal(firstRun[0].subject, 'Reminder: INV-201 from Kinetix Studio');

  const existingLogs: ReminderLogRecord[] = [
    {
      id: 'log1',
      ownerId: 'u1',
      invoiceId: 'i1',
      invoiceNumber: 'INV-201',
      clientId: 'c1',
      clientName: 'Maya',
      ruleType: 'overdue_7',
      channel: 'email',
      recipientEmail: 'maya@northstar.io',
      subject: firstRun[0].subject,
      messagePreview: firstRun[0].messagePreview,
      status: 'sent',
      sentAt: '2026-12-12T08:00:00Z',
    },
  ];
  const secondRun = evaluateAutomatedReminders(invoices, clients, settings, existingLogs, '2026-12-12');
  assert.equal(secondRun.length, 0);
});

test('portal tokens, templates, and safe URL validation behave securely', () => {
  const token = generatePortalToken(24);
  assert.equal(token.length, 24);
  assert.match(token, /^[a-zA-Z0-9]+$/);

  assert.equal(isSafeHttpUrl('https://cdn.example.com/file.pdf'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);

  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(
    renderReminderTemplate('Hello {{clientName}}', {
      clientName: 'Elena',
      invoiceNumber: 'INV-1',
      amount: '$100.00',
      dueDate: '2026-12-12',
      studioName: 'Studio',
    }),
    'Hello Elena',
  );
});

test('validateProfileSettings normalizes valid profiles and rejects invalid inputs', () => {
  const ok = validateProfileSettings({
    studioName: '  Atlas Design Lab  ',
    ownerName: '  Rohan Deshpande ',
    ownerEmail: 'rohan@atlas.design',
    currency: 'EUR',
    defaultTaxRate: 12.5,
    defaultPaymentTermsDays: 30,
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.normalized.studioName, 'Atlas Design Lab');
    assert.equal(ok.normalized.currency, 'EUR');
  }

  const badEmail = validateProfileSettings({
    studioName: 'Atlas',
    ownerName: 'Rohan',
    ownerEmail: 'invalid-email',
    currency: 'USD',
    defaultTaxRate: 0,
    defaultPaymentTermsDays: 14,
  });
  assert.equal(badEmail.valid, false);

  const badTax = validateProfileSettings({
    studioName: 'Atlas',
    ownerName: 'Rohan',
    ownerEmail: 'rohan@atlas.design',
    currency: 'USD',
    defaultTaxRate: 150,
    defaultPaymentTermsDays: 14,
  });
  assert.equal(badTax.valid, false);
});

