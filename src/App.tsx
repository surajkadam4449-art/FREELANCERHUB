import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Menu, RotateCcw, Sparkles } from 'lucide-react';
import { ClientPortalPublicView } from './components/ClientPortalPublicView';
import { ClientsView } from './components/ClientsView';
import { DashboardView } from './components/DashboardView';
import { InvoicesView } from './components/InvoicesView';
import { PortalsAdminView } from './components/PortalsAdminView';
import { ProfileView } from './components/ProfileView';
import { RemindersView } from './components/RemindersView';
import { Sidebar, type WorkspaceTab } from './components/Sidebar';
import {
  computeEffectiveInvoiceStatus,
  evaluateAutomatedReminders,
  formatCurrency,
  getTodayIsoDate,
  renderReminderTemplate,
} from './lib/domain';
import { auth, logOutFirebase, signInWithGoogle } from './lib/firebase';
import {
  deleteCloudClient,
  deleteCloudInvoice,
  deleteCloudPortalFile,
  fetchPublicPortalByToken,
  loadCloudWorkspace,
  loadLocalWorkspace,
  resetLocalWorkspace,
  saveCloudClient,
  saveCloudInvoice,
  saveCloudPortalFile,
  saveCloudReminderDispatch,
  saveCloudSettings,
  saveLocalWorkspace,
  seedCloudWorkspace,
  upsertCloudPortal,
  type WorkspaceSnapshot,
} from './lib/store';
import type {
  ClientRecord,
  InvoiceRecord,
  PortalFileRecord,
  PortalWorkspaceRecord,
  ReminderLogRecord,
  UserWorkspaceSettings,
} from './types/freelancer';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(() => loadLocalWorkspace());
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openCreateInvoice, setOpenCreateInvoice] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Public portal routing via ?portal=<token> or preview button
  const [activePortalToken, setActivePortalToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('portal');
  });
  const [externalPortalData, setExternalPortalData] = useState<{
    portal: PortalWorkspaceRecord;
    files: PortalFileRecord[];
  } | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);

  const authMode: 'local' | 'cloud' = firebaseUser ? 'cloud' : 'local';

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setLoadingCloud(true);
        try {
          const cloudData = await loadCloudWorkspace(
            user.uid,
            user.displayName ?? 'Studio Owner',
            user.email ?? '',
          );
          setWorkspace(cloudData);
        } finally {
          setLoadingCloud(false);
        }
      } else {
        setWorkspace(loadLocalWorkspace());
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!activePortalToken) {
      setExternalPortalData(null);
      return;
    }
    const localMatch = workspace.portals.find((p) => p.portalToken === activePortalToken);
    if (localMatch) {
      setExternalPortalData({
        portal: localMatch,
        files: workspace.portalFiles.filter((f) => f.portalToken === activePortalToken),
      });
      return;
    }

    let cancelled = false;
    setPortalLoading(true);
    fetchPublicPortalByToken(activePortalToken)
      .then((res) => {
        if (!cancelled) {
          setExternalPortalData(res);
        }
      })
      .finally(() => {
        if (!cancelled) setPortalLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activePortalToken, workspace.portals, workspace.portalFiles]);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  const commitLocal = useCallback((updater: (prev: WorkspaceSnapshot) => WorkspaceSnapshot) => {
    setWorkspace((prev) => {
      const next = updater(prev);
      saveLocalWorkspace(next);
      return next;
    });
  }, []);

  const syncPortalInvoiceSummaries = useCallback(
    async (clientId: string, nextInvoices: InvoiceRecord[], currentPortals: PortalWorkspaceRecord[]) => {
      const targetPortal = currentPortals.find((p) => p.clientId === clientId);
      if (!targetPortal) return currentPortals;
      const summaries = nextInvoices
        .filter((inv) => inv.clientId === clientId && inv.status !== 'draft')
        .map((inv) => ({
          invoiceNumber: inv.invoiceNumber,
          title: inv.title,
          status: inv.status,
          dueDate: inv.dueDate,
          totalAmount: inv.totalAmount,
        }));
      const updatedPortal: PortalWorkspaceRecord = {
        ...targetPortal,
        invoiceSummaries: summaries,
        updatedAt: new Date().toISOString(),
      };
      if (authMode === 'cloud') {
        await upsertCloudPortal(updatedPortal, false);
      }
      return currentPortals.map((p) =>
        p.portalToken === updatedPortal.portalToken ? updatedPortal : p,
      );
    },
    [authMode],
  );

  const handleSaveClient = async (client: ClientRecord, isNew: boolean) => {
    const newPortal: PortalWorkspaceRecord | null = isNew
      ? {
          portalToken: client.portalToken,
          ownerId: client.ownerId,
          clientId: client.id,
          clientCompany: client.company,
          studioName: workspace.settings.studioName,
          projectTitle: client.notes || `${client.company} Client Workspace`,
          welcomeNote: 'Welcome to your dedicated project deliverables and invoice portal.',
          allowClientUploads: true,
          invoiceSummaries: [],
          createdAt: client.createdAt,
          updatedAt: client.updatedAt,
        }
      : null;

    if (authMode === 'cloud') {
      await saveCloudClient(client, isNew);
      if (newPortal) {
        await upsertCloudPortal(newPortal, true);
      }
      setWorkspace((prev) => ({
        ...prev,
        clients: isNew
          ? [client, ...prev.clients]
          : prev.clients.map((c) => (c.id === client.id ? client : c)),
        portals: newPortal ? [newPortal, ...prev.portals] : prev.portals,
      }));
    } else {
      commitLocal((prev) => ({
        ...prev,
        clients: isNew
          ? [client, ...prev.clients]
          : prev.clients.map((c) => (c.id === client.id ? client : c)),
        portals: newPortal ? [newPortal, ...prev.portals] : prev.portals,
      }));
    }
    showNotice(isNew ? `Added ${client.company} and generated portal.` : `Updated ${client.company}.`);
  };

  const handleDeleteClient = async (clientId: string) => {
    if (authMode === 'cloud') {
      await deleteCloudClient(clientId);
      setWorkspace((prev) => ({
        ...prev,
        clients: prev.clients.filter((c) => c.id !== clientId),
      }));
    } else {
      commitLocal((prev) => ({
        ...prev,
        clients: prev.clients.filter((c) => c.id !== clientId),
      }));
    }
    showNotice('Client removed.');
  };

  const handleSaveInvoice = async (invoice: InvoiceRecord, isNew: boolean) => {
    const nextInvoices = isNew
      ? [invoice, ...workspace.invoices]
      : workspace.invoices.map((i) => (i.id === invoice.id ? invoice : i));

    if (authMode === 'cloud') {
      await saveCloudInvoice(invoice, isNew);
      const nextPortals = await syncPortalInvoiceSummaries(invoice.clientId, nextInvoices, workspace.portals);
      setWorkspace((prev) => ({
        ...prev,
        invoices: nextInvoices,
        portals: nextPortals,
      }));
    } else {
      const nextPortals = await syncPortalInvoiceSummaries(invoice.clientId, nextInvoices, workspace.portals);
      commitLocal((prev) => ({
        ...prev,
        invoices: nextInvoices,
        portals: nextPortals,
      }));
    }
    showNotice(isNew ? `Created invoice ${invoice.invoiceNumber}.` : `Updated ${invoice.invoiceNumber}.`);
  };

  const handleDeleteInvoice = async (invoiceId: string) => {
    const target = workspace.invoices.find((i) => i.id === invoiceId);
    const nextInvoices = workspace.invoices.filter((i) => i.id !== invoiceId);

    if (authMode === 'cloud') {
      await deleteCloudInvoice(invoiceId);
      const nextPortals = target
        ? await syncPortalInvoiceSummaries(target.clientId, nextInvoices, workspace.portals)
        : workspace.portals;
      setWorkspace((prev) => ({ ...prev, invoices: nextInvoices, portals: nextPortals }));
    } else {
      const nextPortals = target
        ? await syncPortalInvoiceSummaries(target.clientId, nextInvoices, workspace.portals)
        : workspace.portals;
      commitLocal((prev) => ({ ...prev, invoices: nextInvoices, portals: nextPortals }));
    }
    showNotice('Invoice deleted.');
  };

  const handleMarkPaid = async (invoiceId: string) => {
    const inv = workspace.invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status === 'paid') return;
    const todayIso = getTodayIsoDate();
    const updated: InvoiceRecord = {
      ...inv,
      status: 'paid',
      paidDate: todayIso,
      updatedAt: new Date().toISOString(),
    };
    await handleSaveInvoice(updated, false);
    showNotice(`${inv.invoiceNumber} marked as paid.`);
  };

  const handleSendManualReminder = async (invoiceId: string) => {
    const inv = workspace.invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status === 'paid') return;
    const client = workspace.clients.find((c) => c.id === inv.clientId);
    if (!client) return;

    const nowIso = new Date().toISOString();
    const vars = {
      clientName: client.name,
      invoiceNumber: inv.invoiceNumber,
      amount: formatCurrency(inv.totalAmount, workspace.settings.currency),
      dueDate: inv.dueDate,
      studioName: workspace.settings.studioName,
    };

    const log: ReminderLogRecord = {
      id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: workspace.settings.uid,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      clientId: client.id,
      clientName: client.name,
      ruleType: 'manual',
      channel: 'email',
      recipientEmail: client.email,
      subject: renderReminderTemplate(workspace.settings.reminderTemplateSubject, vars),
      messagePreview: renderReminderTemplate(workspace.settings.reminderTemplateBody, vars),
      status: 'sent',
      sentAt: nowIso,
    };

    const updatedInvoice: InvoiceRecord = {
      ...inv,
      reminderCount: inv.reminderCount + 1,
      lastRemindedAt: nowIso,
      updatedAt: nowIso,
    };

    if (authMode === 'cloud') {
      await saveCloudReminderDispatch(log, updatedInvoice);
      setWorkspace((prev) => ({
        ...prev,
        reminderLogs: [log, ...prev.reminderLogs],
        invoices: prev.invoices.map((i) => (i.id === updatedInvoice.id ? updatedInvoice : i)),
      }));
    } else {
      commitLocal((prev) => ({
        ...prev,
        reminderLogs: [log, ...prev.reminderLogs],
        invoices: prev.invoices.map((i) => (i.id === updatedInvoice.id ? updatedInvoice : i)),
      }));
    }
    showNotice(`Payment reminder sent to ${client.email}.`);
  };

  const handleRunReminderSweep = async (): Promise<number> => {
    const todayIso = getTodayIsoDate();
    const planned = evaluateAutomatedReminders(
      workspace.invoices,
      workspace.clients,
      workspace.settings,
      workspace.reminderLogs,
      todayIso,
    );
    if (planned.length === 0) return 0;

    const nowIso = new Date().toISOString();
    const newLogs: ReminderLogRecord[] = [];
    const updatedInvoiceMap = new Map<string, InvoiceRecord>();

    for (const item of planned) {
      const log: ReminderLogRecord = {
        id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: workspace.settings.uid,
        invoiceId: item.invoice.id,
        invoiceNumber: item.invoice.invoiceNumber,
        clientId: item.client.id,
        clientName: item.client.name,
        ruleType: item.ruleType,
        channel: 'email',
        recipientEmail: item.client.email,
        subject: item.subject,
        messagePreview: item.messagePreview,
        status: 'sent',
        sentAt: nowIso,
      };
      const updatedInv: InvoiceRecord = {
        ...item.invoice,
        reminderCount: item.invoice.reminderCount + 1,
        lastRemindedAt: nowIso,
        updatedAt: nowIso,
      };
      if (authMode === 'cloud') {
        await saveCloudReminderDispatch(log, updatedInv);
      }
      newLogs.push(log);
      updatedInvoiceMap.set(updatedInv.id, updatedInv);
    }

    if (authMode === 'cloud') {
      setWorkspace((prev) => ({
        ...prev,
        reminderLogs: [...newLogs, ...prev.reminderLogs],
        invoices: prev.invoices.map((i) => updatedInvoiceMap.get(i.id) ?? i),
      }));
    } else {
      commitLocal((prev) => ({
        ...prev,
        reminderLogs: [...newLogs, ...prev.reminderLogs],
        invoices: prev.invoices.map((i) => updatedInvoiceMap.get(i.id) ?? i),
      }));
    }

    return newLogs.length;
  };

  const handleSaveSettings = async (nextSettings: UserWorkspaceSettings) => {
    const studioChanged = nextSettings.studioName !== workspace.settings.studioName;
    const syncedPortals = studioChanged
      ? workspace.portals.map((p) => ({
          ...p,
          studioName: nextSettings.studioName,
          updatedAt: new Date().toISOString(),
        }))
      : workspace.portals;

    if (authMode === 'cloud') {
      await saveCloudSettings(nextSettings);
      if (studioChanged) {
        for (const p of syncedPortals) {
          await upsertCloudPortal(p, false);
        }
      }
      setWorkspace((prev) => ({
        ...prev,
        settings: nextSettings,
        portals: syncedPortals,
      }));
    } else {
      commitLocal((prev) => ({
        ...prev,
        settings: nextSettings,
        portals: syncedPortals,
      }));
    }
    showNotice('Workspace profile and settings saved.');
  };

  const handleUpdatePortal = async (portal: PortalWorkspaceRecord) => {
    const exists = workspace.portals.some((p) => p.portalToken === portal.portalToken);
    if (authMode === 'cloud') {
      await upsertCloudPortal(portal, !exists);
      setWorkspace((prev) => ({
        ...prev,
        portals: exists
          ? prev.portals.map((p) => (p.portalToken === portal.portalToken ? portal : p))
          : [portal, ...prev.portals],
      }));
    } else {
      commitLocal((prev) => ({
        ...prev,
        portals: exists
          ? prev.portals.map((p) => (p.portalToken === portal.portalToken ? portal : p))
          : [portal, ...prev.portals],
      }));
    }
    showNotice(`Updated portal for ${portal.clientCompany}.`);
  };

  const handleAddPortalFile = async (file: PortalFileRecord) => {
    if (authMode === 'cloud' || externalPortalData) {
      try {
        await saveCloudPortalFile(file);
      } catch (err) {
        // Fallback if testing local preview portal
        if (authMode === 'cloud') throw err;
      }
    }

    if (authMode === 'cloud') {
      setWorkspace((prev) => ({
        ...prev,
        portalFiles: [file, ...prev.portalFiles],
      }));
    } else {
      commitLocal((prev) => ({
        ...prev,
        portalFiles: [file, ...prev.portalFiles],
      }));
    }

    if (externalPortalData && externalPortalData.portal.portalToken === file.portalToken) {
      setExternalPortalData((prev) =>
        prev ? { ...prev, files: [file, ...prev.files] } : prev,
      );
    }
    showNotice(`Shared "${file.fileName}" to portal.`);
  };

  const handleDeletePortalFile = async (portalToken: string, fileId: string) => {
    if (authMode === 'cloud') {
      await deleteCloudPortalFile(portalToken, fileId);
      setWorkspace((prev) => ({
        ...prev,
        portalFiles: prev.portalFiles.filter((f) => f.id !== fileId),
      }));
    } else {
      commitLocal((prev) => ({
        ...prev,
        portalFiles: prev.portalFiles.filter((f) => f.id !== fileId),
      }));
    }
    showNotice('File removed from portal.');
  };

  const handleOpenPortal = (portalToken: string) => {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('portal', portalToken);
    window.history.pushState({}, '', nextUrl.toString());
    setActivePortalToken(portalToken);
  };

  const handleClosePortal = () => {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete('portal');
    window.history.pushState({}, '', nextUrl.toString());
    setActivePortalToken(null);
  };

  const handleSeedCloud = async () => {
    if (!firebaseUser) return;
    setLoadingCloud(true);
    try {
      const seeded = await seedCloudWorkspace(
        firebaseUser.uid,
        firebaseUser.displayName ?? 'Studio Owner',
        firebaseUser.email ?? '',
      );
      setWorkspace(seeded);
      showNotice('Sample clients, invoices, and portals imported to your cloud workspace.');
    } finally {
      setLoadingCloud(false);
    }
  };

  const overdueCount = useMemo(() => {
    const todayIso = getTodayIsoDate();
    return workspace.invoices.filter(
      (i) => computeEffectiveInvoiceStatus(i, todayIso) === 'overdue',
    ).length;
  }, [workspace.invoices]);

  // If viewing an external/preview Client Portal
  if (activePortalToken) {
    if (portalLoading) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-500">
          Loading client portal...
        </div>
      );
    }
    if (!externalPortalData) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
            <h1 className="text-lg font-semibold text-slate-900">Portal Not Found</h1>
            <p className="text-sm text-slate-500 mt-2 mb-6">
              This client portal link may have expired or is invalid.
            </p>
            <button
              type="button"
              onClick={handleClosePortal}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              Return to FreelancerHub
            </button>
          </div>
        </div>
      );
    }
    return (
      <ClientPortalPublicView
        portal={externalPortalData.portal}
        files={externalPortalData.files}
        currency={workspace.settings.currency}
        onClientUploadFile={handleAddPortalFile}
        onBackToStudio={handleClosePortal}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        settings={workspace.settings}
        authMode={authMode}
        userEmail={firebaseUser?.email}
        onSignInGoogle={() => signInWithGoogle()}
        onSignOut={() => logOutFirebase()}
        overdueCount={overdueCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar (Mobile menu trigger + breadcrumbs + quick action) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 no-print shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-slate-500 truncate">
              {workspace.settings.studioName}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {statusNotice && (
              <span
                role="status"
                className="hidden md:inline-block text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-md"
              >
                {statusNotice}
              </span>
            )}
            {authMode === 'local' && (
              <button
                type="button"
                onClick={() => {
                  const fresh = resetLocalWorkspace();
                  setWorkspace(fresh);
                  showNotice('Demo workspace data reset.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Demo
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {!authReady || loadingCloud ? (
            <div className="py-16 text-center text-sm text-slate-500">Syncing workspace...</div>
          ) : (
            <>
              {authMode === 'cloud' && workspace.clients.length === 0 && (
                <div className="mb-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Your cloud workspace is empty</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Import sample clients, invoices, reminder logs, and portals or add your first client manually.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSeedCloud}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Import Sample Workspace
                  </button>
                </div>
              )}

              {activeTab === 'overview' && (
                <DashboardView
                  clients={workspace.clients}
                  invoices={workspace.invoices}
                  portalFiles={workspace.portalFiles}
                  settings={workspace.settings}
                  onNavigate={setActiveTab}
                  onCreateInvoice={() => {
                    setOpenCreateInvoice(true);
                    setActiveTab('invoices');
                  }}
                  onSendReminder={handleSendManualReminder}
                  onMarkPaid={handleMarkPaid}
                />
              )}

              {activeTab === 'clients' && (
                <ClientsView
                  clients={workspace.clients}
                  invoices={workspace.invoices}
                  settings={workspace.settings}
                  onSaveClient={handleSaveClient}
                  onDeleteClient={handleDeleteClient}
                  onOpenPortal={handleOpenPortal}
                />
              )}

              {activeTab === 'invoices' && (
                <InvoicesView
                  clients={workspace.clients}
                  invoices={workspace.invoices}
                  settings={workspace.settings}
                  onSaveInvoice={handleSaveInvoice}
                  onDeleteInvoice={handleDeleteInvoice}
                  onMarkPaid={handleMarkPaid}
                  onSendReminder={handleSendManualReminder}
                  initialOpenCreate={openCreateInvoice}
                  onConsumeOpenCreate={() => setOpenCreateInvoice(false)}
                />
              )}

              {activeTab === 'reminders' && (
                <RemindersView
                  clients={workspace.clients}
                  invoices={workspace.invoices}
                  reminderLogs={workspace.reminderLogs}
                  settings={workspace.settings}
                  onSaveSettings={handleSaveSettings}
                  onRunSweep={handleRunReminderSweep}
                />
              )}

              {activeTab === 'portals' && (
                <PortalsAdminView
                  clients={workspace.clients}
                  portals={workspace.portals}
                  portalFiles={workspace.portalFiles}
                  settings={workspace.settings}
                  onUpdatePortal={handleUpdatePortal}
                  onAddPortalFile={handleAddPortalFile}
                  onDeletePortalFile={handleDeletePortalFile}
                  onOpenPublicPortal={handleOpenPortal}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileView
                  settings={workspace.settings}
                  authMode={authMode}
                  userEmail={firebaseUser?.email}
                  onSaveProfile={handleSaveSettings}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
