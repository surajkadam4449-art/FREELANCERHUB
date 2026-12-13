import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Plus,
  Upload,
} from 'lucide-react';
import { formatCurrency, formatFileSize, isSafeHttpUrl } from '../lib/domain';
import type {
  CurrencyCode,
  PortalFileCategory,
  PortalFileRecord,
  PortalWorkspaceRecord,
} from '../types/freelancer';

interface ClientPortalPublicViewProps {
  portal: PortalWorkspaceRecord;
  files: PortalFileRecord[];
  currency?: CurrencyCode;
  onClientUploadFile: (file: PortalFileRecord) => Promise<void> | void;
  onBackToStudio?: () => void;
}

export function ClientPortalPublicView({
  portal,
  files,
  currency = 'USD',
  onClientUploadFile,
  onBackToStudio,
}: ClientPortalPublicViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | PortalFileCategory>('all');
  const [fileName, setFileName] = useState('');
  const [sizeBytes, setSizeBytes] = useState(512_000);
  const [mimeType, setMimeType] = useState('application/pdf');
  const [summary, setSummary] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState(false);

  const filteredFiles = useMemo(() => {
    return files
      .filter((f) => categoryFilter === 'all' || f.category === categoryFilter)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [files, categoryFilter]);

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setFileName(picked.name);
    setSizeBytes(picked.size || 1024);
    setMimeType(picked.type || 'application/octet-stream');
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fileName.trim()) return;

    await onClientUploadFile({
      id: `pf_client_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: portal.ownerId,
      portalToken: portal.portalToken,
      fileName: fileName.trim(),
      category: 'feedback',
      sizeBytes,
      mimeType,
      summary: summary.trim(),
      uploadedBy: 'client',
      createdAt: new Date().toISOString(),
    });
    setFileName('');
    setSummary('');
    setUploadSuccess(true);
    setTimeout(() => setUploadSuccess(false), 3000);
  }

  function handleDownloadManifest(file: PortalFileRecord) {
    if (file.fileUrl && isSafeHttpUrl(file.fileUrl)) {
      window.open(file.fileUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const content = [
      `FreelancerHub Shared Deliverable`,
      `Studio: ${portal.studioName}`,
      `Client: ${portal.clientCompany}`,
      `File: ${file.fileName}`,
      `Category: ${file.category}`,
      `Shared: ${file.createdAt}`,
      `Notes: ${file.summary || 'N/A'}`,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${file.fileName}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight font-display whitespace-nowrap shrink-0">
            {portal.studioName}
          </span>
          <nav className="hidden sm:flex items-center gap-6 text-sm text-slate-300">
            <a href="#portal-files" className="hover:text-white whitespace-nowrap shrink-0">
              Deliverables
            </a>
            <a href="#portal-invoices" className="hover:text-white whitespace-nowrap shrink-0">
              Invoices
            </a>
          </nav>
          {onBackToStudio ? (
            <button
              type="button"
              onClick={onBackToStudio}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-900 bg-white rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Workspace
            </button>
          ) : (
            <span className="text-xs font-medium text-slate-300 whitespace-nowrap shrink-0">
              {portal.clientCompany} Portal
            </span>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <p className="text-xs font-medium text-blue-600">Client Workspace · {portal.clientCompany}</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">{portal.projectTitle}</h1>
          {portal.welcomeNote && (
            <p className="text-sm text-slate-600 mt-2 max-w-3xl leading-relaxed">{portal.welcomeNote}</p>
          )}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Shared Files */}
          <section id="portal-files" className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">Shared Deliverables & Contracts</h2>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'deliverable', 'contract', 'brand_asset', 'feedback'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize whitespace-nowrap ${
                      categoryFilter === cat ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {filteredFiles.length === 0 ? (
              <div className="py-12 text-center px-6">
                <FolderOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-900">No files in this category</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredFiles.map((file) => (
                  <div key={file.id} className="p-5 flex items-center justify-between gap-4 hover:bg-slate-50">
                    <div className="flex items-start gap-3 min-w-0">
                      <FileText className="w-5 h-5 text-slate-500 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{file.fileName}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className="capitalize">{file.category.replace('_', ' ')}</span>
                          <span> · </span>
                          <span className="font-mono-num">{formatFileSize(file.sizeBytes)}</span>
                          <span> · </span>
                          <span className="font-mono-num">{file.createdAt.slice(0, 10)}</span>
                        </p>
                        {file.summary && <p className="text-xs text-slate-600 mt-1">{file.summary}</p>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadManifest(file)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0 whitespace-nowrap"
                    >
                      {file.fileUrl ? <ExternalLink className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                      {file.fileUrl ? 'Open' : 'Download'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Right Column: Client Upload & Invoices */}
          <div className="space-y-6">
            {portal.allowClientUploads && (
              <form onSubmit={handleUploadSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">Send Files to Studio</h2>
                <label
                  htmlFor="client-portal-upload"
                  className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-medium text-slate-700"
                >
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>Select File</span>
                </label>
                <input id="client-portal-upload" type="file" onChange={handleFilePick} className="sr-only" />

                <div>
                  <label htmlFor="cp-file-name" className="block text-xs font-medium text-slate-700 mb-1">
                    File Name
                  </label>
                  <input
                    id="cp-file-name"
                    type="text"
                    required
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    placeholder="Feedback-Notes.pdf"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="cp-file-summary" className="block text-xs font-medium text-slate-700 mb-1">
                    Message
                  </label>
                  <textarea
                    id="cp-file-summary"
                    rows={2}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Notes for the studio team..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                {uploadSuccess && (
                  <p className="text-xs font-medium text-emerald-700">File uploaded to portal.</p>
                )}
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4" />
                  Upload File
                </button>
              </form>
            )}

            <section id="portal-invoices" className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-semibold text-slate-900 mb-4">Invoice Summary</h2>
              {portal.invoiceSummaries.length === 0 ? (
                <p className="text-xs text-slate-500">No active invoices issued yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {portal.invoiceSummaries.map((inv) => (
                    <div key={inv.invoiceNumber} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono-num text-xs font-semibold text-slate-900">{inv.invoiceNumber}</p>
                        <p className="text-xs text-slate-500 truncate">{inv.title}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-num font-semibold text-slate-900">
                          {formatCurrency(inv.totalAmount, currency)}
                        </p>
                        <p
                          className={`text-xs font-medium capitalize ${
                            inv.status === 'paid'
                              ? 'text-emerald-700'
                              : inv.status === 'overdue'
                                ? 'text-red-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {inv.status}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
