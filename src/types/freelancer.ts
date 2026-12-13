export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'CAD' | 'AUD';

export type ClientStatus = 'active' | 'retainer' | 'archived';

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue';

export type ReminderRuleType = 'upcoming' | 'due_today' | 'overdue_7' | 'overdue_14' | 'manual';

export type PortalFileCategory = 'deliverable' | 'contract' | 'invoice_pdf' | 'brand_asset' | 'feedback';

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ClientRecord {
  id: string;
  ownerId: string;
  name: string;
  company: string;
  email: string;
  phone?: string;
  status: ClientStatus;
  paymentTermsDays: number;
  hourlyRate?: number;
  portalToken: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceRecord {
  id: string;
  ownerId: string;
  clientId: string;
  clientName: string;
  clientCompany: string;
  invoiceNumber: string;
  title: string;
  status: InvoiceStatus;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  paidDate?: string; // YYYY-MM-DD
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  lineItems: InvoiceLineItem[];
  reminderCount: number;
  lastRemindedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderLogRecord {
  id: string;
  ownerId: string;
  invoiceId: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  ruleType: ReminderRuleType;
  channel: 'email' | 'portal_notice';
  recipientEmail: string;
  subject: string;
  messagePreview: string;
  status: 'sent' | 'scheduled';
  sentAt: string;
}

export interface PortalInvoiceSummary {
  invoiceNumber: string;
  title: string;
  status: InvoiceStatus;
  dueDate: string;
  totalAmount: number;
}

export interface PortalWorkspaceRecord {
  portalToken: string;
  ownerId: string;
  clientId: string;
  clientCompany: string;
  studioName: string;
  projectTitle: string;
  welcomeNote?: string;
  allowClientUploads: boolean;
  invoiceSummaries: PortalInvoiceSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface PortalFileRecord {
  id: string;
  ownerId: string;
  portalToken: string;
  fileName: string;
  category: PortalFileCategory;
  sizeBytes: number;
  mimeType: string;
  summary?: string;
  uploadedBy: 'freelancer' | 'client';
  fileUrl?: string;
  createdAt: string;
}

export interface UserWorkspaceSettings {
  uid: string;
  studioName: string;
  ownerName: string;
  ownerEmail: string;
  currency: CurrencyCode;
  defaultTaxRate: number;
  defaultPaymentTermsDays: number;
  reminderEnabled: boolean;
  reminderDaysBefore: number;
  reminderDaysAfter: number[];
  reminderTemplateSubject: string;
  reminderTemplateBody: string;
  createdAt: string;
  updatedAt: string;
}

export interface RevenueMetrics {
  totalCollected: number;
  outstandingBalance: number;
  overdueBalance: number;
  activeClientsCount: number;
  collectionRate: number;
  averageInvoiceValue: number;
}

export interface MonthlyRevenuePoint {
  monthKey: string;
  label: string;
  collected: number;
  invoiced: number;
}
