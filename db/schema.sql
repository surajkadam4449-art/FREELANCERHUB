-- FreelancerHub PostgreSQL Schema
-- Compatible with Vercel Postgres, Neon, Supabase, and standard PostgreSQL 15+

CREATE TABLE IF NOT EXISTS workspace_settings (
  id TEXT PRIMARY KEY,
  studio_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD')),
  default_tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  default_payment_terms_days INTEGER NOT NULL DEFAULT 14,
  reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  reminder_days_before INTEGER NOT NULL DEFAULT 3,
  reminder_days_after INTEGER[] NOT NULL DEFAULT ARRAY[7, 14],
  reminder_template_subject TEXT NOT NULL,
  reminder_template_body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  company TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retainer', 'archived')),
  payment_terms_days INTEGER NOT NULL DEFAULT 14,
  hourly_rate NUMERIC(10, 2) DEFAULT 0,
  portal_token TEXT NOT NULL UNIQUE,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clients_owner ON clients (owner_id);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  client_id TEXT NOT NULL REFERENCES clients (id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('draft', 'sent', 'paid', 'overdue')),
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  paid_date DATE,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  reminder_count INTEGER NOT NULL DEFAULT 0,
  last_reminded_at TIMESTAMPTZ,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoices_owner ON invoices (owner_id);
CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices (client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status_due ON invoices (status, due_date);

CREATE TABLE IF NOT EXISTS invoice_line_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reminder_logs (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES clients (id) ON DELETE CASCADE,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('upcoming', 'due_today', 'overdue_7', 'overdue_14', 'manual')),
  channel TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'portal_notice')),
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message_preview TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'scheduled')),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reminder_logs_invoice ON reminder_logs (invoice_id, sent_at DESC);

CREATE TABLE IF NOT EXISTS portal_workspaces (
  portal_token TEXT PRIMARY KEY REFERENCES clients (portal_token) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  client_id TEXT NOT NULL REFERENCES clients (id) ON DELETE CASCADE,
  client_company TEXT NOT NULL,
  studio_name TEXT NOT NULL,
  project_title TEXT NOT NULL,
  welcome_note TEXT DEFAULT '',
  allow_client_uploads BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_files (
  id TEXT PRIMARY KEY,
  portal_token TEXT NOT NULL REFERENCES portal_workspaces (portal_token) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('deliverable', 'contract', 'invoice_pdf', 'brand_asset', 'feedback')),
  size_bytes BIGINT NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL,
  summary TEXT DEFAULT '',
  uploaded_by TEXT NOT NULL CHECK (uploaded_by IN ('freelancer', 'client')),
  file_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_files_token ON portal_files (portal_token, created_at DESC);
