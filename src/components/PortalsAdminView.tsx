import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  FolderKanban,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatFileSize, isSafeHttpUrl } from '../lib/domain';
import type {
  ClientRecord,
  PortalFileCategory,
  PortalFileRecord,
  PortalWorkspaceRecord,
  UserWorkspaceSettings,
} from '../types/freelancer';

interface PortalsAdminViewProps {
  clients: ClientRecord[];
  portals: PortalWorkspaceRecord[];
  portalFiles: PortalFileRecord[];
  settings: UserWorkspaceSettings;
  onUpdatePortal: (portal: PortalWorkspaceRecord) => Promise<void> | void;
  onAddPortalFile: (file: PortalFileRecord) => Promise<void> | void;
  onDeletePortalFile: (portalToken: string, fileId: string) => Promise<void> | void;
  onOpenPublicPortal: (portalToken: string) => void;
}

export function PortalsAdminView({
  clients,
  portals,
  portalFiles,
  settings,
  onUpdatePortal,
  onAddPortalFile,
  onDeletePortalFile,
  onOpenPublicPortal,
}: PortalsAdminViewProps) {
  const [selectedClientId, setSelectedClientId] = useState(clients[0]?.id ?? '');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? clients[0] ?? null,
    [clients, selectedClientId],
  );

  const activePortal = useMemo(() => {
    if (!selectedClient) return null;
    return (
      portals.find((p) => p.portalToken === selectedClient.portalToken) ?? {
        portalToken: selectedClient.portalToken,
        ownerId: settings.uid,
        clientId: selectedClient.id,
        clientCompany: selectedClient.company,
        studioName: settings.studioName,
        projectTitle: selectedClient.notes || `${selectedClient.company} Client Workspace`,
        welcomeNote: 'Welcome to your dedicated file-sharing and invoice portal.',
        allowClientUploads: true,
        invoiceSummaries: [],
        createdAt: selectedClient.createdAt,
        updatedAt: selectedClient.updatedAt,
      }
    );
  }, [selectedClient, portals, settings.uid, settings.studioName]);

  const activeFiles = useMemo(() => {
    if (!activePortal) return [];
    return portalFiles
      .filter((f) => f.portalToken === activePortal.portalToken)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [portalFiles, activePortal]);

  // Portal settings form state
  const [projectTitle, setProjectTitle] = useState(activePortal?.projectTitle ?? '');
  const [welcomeNote, setWelcomeNote] = useState(activePortal?.welcomeNote ?? '');
  const [allowUploads, setAllowUploads] = useState(activePortal?.allowClientUploads ?? true);
  const [portalSaved, setPortalSaved] = useState(false);

  // New file form state
  const [fileName, setFileName] = useState('');
  const [category, setCategory] = useState<PortalFileCategory>('deliverable');
  const [sizeBytes, setSizeBytes] = useState(1_240_000);
  const [mimeType, setMimeType] = useState('application/pdf');
  const [fileUrl, setFileUrl] = useState('');
  const [summary, setSummary] = useState('');
  const [fileError, setFileError] = useState('');

  React.useEffect(() => {
    if (activePortal) {
      setProjectTitle(activePortal.projectTitle);
      setWelcomeNote(activePortal.welcomeNote ?? '');
      setAllowUploads(activePortal.allowClientUploads);
    }
  }, [activePortal?.portalToken]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleLocalFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setFileName(picked.name);
    setSizeBytes(picked.size || 1024);
    setMimeType(picked.type || 'application/octet-stream');
    setFileError('');
  }

  async function handleSavePortalSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!activePortal) return;
    await onUpdatePortal({
      ...activePortal,
      projectTitle: projectTitle.trim() || `${activePortal.clientCompany} Client Workspace`,
      welcomeNote: welcomeNote.trim(),
      allowClientUploads: allowUploads,
      updatedAt: new Date().toISOString(),
    });
    setPortalSaved(true);
    setTimeout(() => setPortalSaved(false), 2000);
  }

  async function handleShareFile(e: React.FormEvent) {
    e.preventDefault();
    if (!activePortal) return;
    if (!fileName.trim()) {
      setFileError('Select a file or enter a deliverable filename.');
      return;
    }
    if (fileUrl.trim() && !isSafeHttpUrl(fileUrl)) {
      setFileError('External file link must begin with https:// or http://.');
      return;
    }

    const newFile: PortalFileRecord = {
      id: `pf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: settings.uid,
      portalToken: activePortal.portalToken,
      fileName: fileName.trim(),
      category,
      sizeBytes: Math.max(0, sizeBytes),
      mimeType: mimeType || 'application/octet-stream',
      summary: summary.trim(),
      uploadedBy: 'freelancer',
      fileUrl: fileUrl.trim(),
      createdAt: new Date().toISOString(),
    };

    await onAddPortalFile(newFile);
    setFileName('');
    setFileUrl('');
    setSummary('');
    setFileError('');
  }

  function handleCopyLink(token: string) {
    const url = `${window.location.origin}/?portal=${token}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedToken(token);
    setTimeout(() => setCopiedToken((curr) => (curr === token ? null : curr)), 2000);
  }

  if (!selectedClient || !activePortal) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <FolderKanban className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <p className="text-sm font-medium text-slate-900">No client portals yet</p>
        <p className="text-xs text-slate-500 mt-1">Create a client first to generate their dedicated file portal.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Client Portals & File Sharing</h1>
          <p className="text-sm text-slate-500 mt-1">
            Share project deliverables, contracts, and live invoice statuses with a dedicated client link.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleCopyLink(activePortal.portalToken)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedToken === activePortal.portalToken ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                Link Copied
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Copy Share Link
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onOpenPublicPortal(activePortal.portalToken)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" />
            Open Client Portal
          </button>
        </div>
      </div>

      {/* Client Selector Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-xl p-3">
        <span className="text-xs font-medium text-slate-500 px-2">Select Client:</span>
        {clients.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedClientId(c.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              c.id === selectedClient.id
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {c.company}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Upload / Share Deliverable Form */}
        <div className="xl:col-span-1 space-y-6">
          <form onSubmit={handleShareFile} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Share Deliverable or File</h2>

            {fileError && (
              <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {fileError}
              </div>
            )}

            <div>
              <label
                htmlFor="portal-file-picker"
                className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-medium text-slate-700"
              >
                <Upload className="w-4 h-4 text-slate-500" />
                <span>Choose File from Device</span>
              </label>
              <input
                id="portal-file-picker"
                type="file"
                onChange={handleLocalFileSelect}
                className="sr-only"
              />
            </div>

            <div>
              <label htmlFor="pf-name" className="block text-xs font-medium text-slate-700 mb-1">
                File Name
              </label>
              <input
                id="pf-name"
                type="text"
                required
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="Design-System-Handoff-v3.pdf"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pf-category" className="block text-xs font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  id="pf-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PortalFileCategory)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="deliverable">Deliverable</option>
                  <option value="contract">Contract</option>
                  <option value="invoice_pdf">Invoice PDF</option>
                  <option value="brand_asset">Brand Asset</option>
                  <option value="feedback">Feedback</option>
                </select>
              </div>
              <div>
                <label htmlFor="pf-url" className="block text-xs font-medium text-slate-700 mb-1">
                  Cloud Link (optional)
                </label>
                <input
                  id="pf-url"
                  type="url"
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pf-summary" className="block text-xs font-medium text-slate-700 mb-1">
                Release Notes
              </label>
              <textarea
                id="pf-summary"
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe what's included in this file..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Publish to Portal
            </button>
          </form>

          {/* Portal Settings Card */}
          <form onSubmit={handleSavePortalSettings} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Portal Access Settings</h2>
            <div>
              <label htmlFor="portal-title" className="block text-xs font-medium text-slate-700 mb-1">
                Portal Project Title
              </label>
              <input
                id="portal-title"
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label htmlFor="portal-welcome" className="block text-xs font-medium text-slate-700 mb-1">
                Client Welcome Note
              </label>
              <textarea
                id="portal-welcome"
                rows={2}
                value={welcomeNote}
                onChange={(e) => setWelcomeNote(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allowUploads}
                onChange={(e) => setAllowUploads(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600"
              />
              <span>Allow client to upload feedback & assets</span>
            </label>
            <div className="flex items-center justify-between">
              {portalSaved ? (
                <span className="text-xs font-medium text-emerald-700">Settings saved</span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Save Portal Settings
              </button>
            </div>
          </form>
        </div>

        {/* Shared Files List */}
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {activePortal.clientCompany} · Shared Files
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
                Portal Token: {activePortal.portalToken}
              </p>
            </div>
            <span className="font-mono-num text-xs text-slate-500">{activeFiles.length} file(s)</span>
          </div>

          {activeFiles.length === 0 ? (
            <div className="py-14 text-center px-6">
              <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900">No files shared with {activePortal.clientCompany} yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Use the form on the left to publish deliverables, contracts, or invoices.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeFiles.map((file) => (
                <div key={file.id} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-50">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-slate-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{file.fileName}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <span className="capitalize">{file.category.replace('_', ' ')}</span>
                        <span> · </span>
                        <span className="font-mono-num">{formatFileSize(file.sizeBytes)}</span>
                        <span> · </span>
                        <span className="capitalize">Uploaded by {file.uploadedBy}</span>
                        <span> · </span>
                        <span className="font-mono-num">{file.createdAt.slice(0, 10)}</span>
                      </p>
                      {file.summary && <p className="text-xs text-slate-600 mt-1.5">{file.summary}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {file.fileUrl && isSafeHttpUrl(file.fileUrl) && (
                      <a
                        href={file.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-md"
                      >
                        Open Link
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeletePortalFile(activePortal.portalToken, file.id)}
                      aria-label={`Remove ${file.fileName}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
