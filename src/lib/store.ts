import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { createSeedWorkspace, DEFAULT_USER_SETTINGS } from './seedData';
import type {
  ClientRecord,
  InvoiceRecord,
  PortalFileRecord,
  PortalWorkspaceRecord,
  ReminderLogRecord,
  UserWorkspaceSettings,
} from '../types/freelancer';

export interface WorkspaceSnapshot {
  settings: UserWorkspaceSettings;
  clients: ClientRecord[];
  invoices: InvoiceRecord[];
  reminderLogs: ReminderLogRecord[];
  portals: PortalWorkspaceRecord[];
  portalFiles: PortalFileRecord[];
}

const LOCAL_STORAGE_KEY = 'freelancerhub_workspace_v1';

function toIsoString(value: unknown, fallback = new Date().toISOString()): string {
  if (typeof value === 'string') return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

export function loadLocalWorkspace(): WorkspaceSnapshot {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceSnapshot;
      if (parsed && Array.isArray(parsed.clients) && Array.isArray(parsed.invoices)) {
        return parsed;
      }
    }
  } catch {
    // Ignore corrupt localStorage and re-seed cleanly
  }
  const seeded = createSeedWorkspace('demo-workspace');
  saveLocalWorkspace(seeded);
  return seeded;
}

export function saveLocalWorkspace(snapshot: WorkspaceSnapshot): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
  } catch (err) {
    console.error('Unable to persist local workspace:', err);
  }
}

export function resetLocalWorkspace(): WorkspaceSnapshot {
  const seeded = createSeedWorkspace('demo-workspace');
  saveLocalWorkspace(seeded);
  return seeded;
}

export async function loadCloudWorkspace(
  uid: string,
  ownerName: string,
  ownerEmail: string,
): Promise<WorkspaceSnapshot> {
  let settings: UserWorkspaceSettings = {
    ...DEFAULT_USER_SETTINGS,
    uid,
    ownerName: ownerName || DEFAULT_USER_SETTINGS.ownerName,
    ownerEmail: ownerEmail || DEFAULT_USER_SETTINGS.ownerEmail,
  };

  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const d = userSnap.data();
      settings = {
        ...settings,
        studioName: d.studioName ?? settings.studioName,
        ownerName: d.ownerName ?? settings.ownerName,
        ownerEmail: d.ownerEmail ?? settings.ownerEmail,
        currency: d.currency ?? settings.currency,
        defaultTaxRate: typeof d.defaultTaxRate === 'number' ? d.defaultTaxRate : settings.defaultTaxRate,
        defaultPaymentTermsDays:
          typeof d.defaultPaymentTermsDays === 'number'
            ? d.defaultPaymentTermsDays
            : settings.defaultPaymentTermsDays,
        reminderEnabled: typeof d.reminderEnabled === 'boolean' ? d.reminderEnabled : settings.reminderEnabled,
        reminderDaysBefore:
          typeof d.reminderDaysBefore === 'number' ? d.reminderDaysBefore : settings.reminderDaysBefore,
        reminderDaysAfter: Array.isArray(d.reminderDaysAfter) ? d.reminderDaysAfter : settings.reminderDaysAfter,
        reminderTemplateSubject: d.reminderTemplateSubject ?? settings.reminderTemplateSubject,
        reminderTemplateBody: d.reminderTemplateBody ?? settings.reminderTemplateBody,
        createdAt: toIsoString(d.createdAt, settings.createdAt),
        updatedAt: toIsoString(d.updatedAt, settings.updatedAt),
      };
    } else {
      await setDoc(userRef, {
        uid,
        studioName: settings.studioName,
        ownerName: settings.ownerName,
        ownerEmail: settings.ownerEmail,
        currency: settings.currency,
        defaultTaxRate: settings.defaultTaxRate,
        defaultPaymentTermsDays: settings.defaultPaymentTermsDays,
        reminderEnabled: settings.reminderEnabled,
        reminderDaysBefore: settings.reminderDaysBefore,
        reminderDaysAfter: settings.reminderDaysAfter,
        reminderTemplateSubject: settings.reminderTemplateSubject,
        reminderTemplateBody: settings.reminderTemplateBody,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  let clients: ClientRecord[] = [];
  try {
    const clientsSnap = await getDocs(
      query(collection(db, 'clients'), where('ownerId', '==', uid), limit(100)),
    );
    clients = clientsSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        name: d.name,
        company: d.company,
        email: d.email,
        phone: d.phone ?? '',
        status: d.status,
        paymentTermsDays: d.paymentTermsDays,
        hourlyRate: d.hourlyRate,
        portalToken: d.portalToken,
        notes: d.notes ?? '',
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clients');
  }

  let invoices: InvoiceRecord[] = [];
  try {
    const invSnap = await getDocs(
      query(collection(db, 'invoices'), where('ownerId', '==', uid), limit(150)),
    );
    invoices = invSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        clientId: d.clientId,
        clientName: d.clientName,
        clientCompany: d.clientCompany,
        invoiceNumber: d.invoiceNumber,
        title: d.title,
        status: d.status,
        issueDate: d.issueDate,
        dueDate: d.dueDate,
        paidDate: d.paidDate,
        subtotal: d.subtotal,
        taxRate: d.taxRate,
        taxAmount: d.taxAmount,
        totalAmount: d.totalAmount,
        lineItems: Array.isArray(d.lineItems) ? d.lineItems : [],
        reminderCount: d.reminderCount ?? 0,
        lastRemindedAt: d.lastRemindedAt,
        notes: d.notes ?? '',
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'invoices');
  }

  let reminderLogs: ReminderLogRecord[] = [];
  try {
    const logsSnap = await getDocs(
      query(collection(db, 'reminderLogs'), where('ownerId', '==', uid), limit(150)),
    );
    reminderLogs = logsSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        invoiceId: d.invoiceId,
        invoiceNumber: d.invoiceNumber,
        clientId: d.clientId,
        clientName: d.clientName,
        ruleType: d.ruleType,
        channel: d.channel,
        recipientEmail: d.recipientEmail,
        subject: d.subject,
        messagePreview: d.messagePreview,
        status: d.status,
        sentAt: toIsoString(d.sentAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reminderLogs');
  }

  const portals: PortalWorkspaceRecord[] = [];
  const portalFiles: PortalFileRecord[] = [];

  for (const client of clients) {
    if (!client.portalToken) continue;
    try {
      const portalSnap = await getDoc(doc(db, 'portals', client.portalToken));
      if (portalSnap.exists()) {
        const d = portalSnap.data();
        portals.push({
          portalToken: portalSnap.id,
          ownerId: d.ownerId,
          clientId: d.clientId,
          clientCompany: d.clientCompany,
          studioName: d.studioName,
          projectTitle: d.projectTitle,
          welcomeNote: d.welcomeNote ?? '',
          allowClientUploads: Boolean(d.allowClientUploads),
          invoiceSummaries: Array.isArray(d.invoiceSummaries) ? d.invoiceSummaries : [],
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        });
      }
      const filesSnap = await getDocs(
        query(collection(db, 'portals', client.portalToken, 'files'), limit(50)),
      );
      for (const fDoc of filesSnap.docs) {
        const fd = fDoc.data();
        portalFiles.push({
          id: fDoc.id,
          ownerId: fd.ownerId,
          portalToken: fd.portalToken,
          fileName: fd.fileName,
          category: fd.category,
          sizeBytes: fd.sizeBytes,
          mimeType: fd.mimeType,
          summary: fd.summary ?? '',
          uploadedBy: fd.uploadedBy,
          fileUrl: fd.fileUrl ?? '',
          createdAt: toIsoString(fd.createdAt),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `portals/${client.portalToken}`);
    }
  }

  return { settings, clients, invoices, reminderLogs, portals, portalFiles };
}

export async function seedCloudWorkspace(uid: string, ownerName: string, ownerEmail: string): Promise<WorkspaceSnapshot> {
  const seed = createSeedWorkspace(uid);
  seed.settings.ownerName = ownerName || seed.settings.ownerName;
  seed.settings.ownerEmail = ownerEmail || seed.settings.ownerEmail;

  try {
    const batch = writeBatch(db);
    for (const c of seed.clients) {
      batch.set(doc(db, 'clients', c.id), {
        ownerId: uid,
        name: c.name,
        company: c.company,
        email: c.email,
        phone: c.phone ?? '',
        status: c.status,
        paymentTermsDays: c.paymentTermsDays,
        hourlyRate: c.hourlyRate ?? 0,
        portalToken: c.portalToken,
        notes: c.notes ?? '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    const invBatch = writeBatch(db);
    for (const inv of seed.invoices) {
      invBatch.set(doc(db, 'invoices', inv.id), {
        ownerId: uid,
        clientId: inv.clientId,
        clientName: inv.clientName,
        clientCompany: inv.clientCompany,
        invoiceNumber: inv.invoiceNumber,
        title: inv.title,
        status: inv.status,
        issueDate: inv.issueDate,
        dueDate: inv.dueDate,
        ...(inv.paidDate ? { paidDate: inv.paidDate } : {}),
        subtotal: inv.subtotal,
        taxRate: inv.taxRate,
        taxAmount: inv.taxAmount,
        totalAmount: inv.totalAmount,
        lineItems: inv.lineItems,
        reminderCount: inv.reminderCount,
        ...(inv.lastRemindedAt ? { lastRemindedAt: inv.lastRemindedAt } : {}),
        notes: inv.notes ?? '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await invBatch.commit();

    const portalBatch = writeBatch(db);
    for (const p of seed.portals) {
      portalBatch.set(doc(db, 'portals', p.portalToken), {
        ownerId: uid,
        clientId: p.clientId,
        clientCompany: p.clientCompany,
        studioName: p.studioName,
        projectTitle: p.projectTitle,
        welcomeNote: p.welcomeNote ?? '',
        allowClientUploads: p.allowClientUploads,
        invoiceSummaries: p.invoiceSummaries,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await portalBatch.commit();

    const fileBatch = writeBatch(db);
    for (const f of seed.portalFiles) {
      fileBatch.set(doc(db, 'portals', f.portalToken, 'files', f.id), {
        ownerId: uid,
        portalToken: f.portalToken,
        fileName: f.fileName,
        category: f.category,
        sizeBytes: f.sizeBytes,
        mimeType: f.mimeType,
        summary: f.summary ?? '',
        uploadedBy: f.uploadedBy,
        fileUrl: f.fileUrl ?? '',
        createdAt: serverTimestamp(),
      });
    }
    await fileBatch.commit();

    const logBatch = writeBatch(db);
    for (const l of seed.reminderLogs) {
      logBatch.set(doc(db, 'reminderLogs', l.id), {
        ownerId: uid,
        invoiceId: l.invoiceId,
        invoiceNumber: l.invoiceNumber,
        clientId: l.clientId,
        clientName: l.clientName,
        ruleType: l.ruleType,
        channel: l.channel,
        recipientEmail: l.recipientEmail,
        subject: l.subject,
        messagePreview: l.messagePreview,
        status: l.status,
        sentAt: serverTimestamp(),
      });
    }
    await logBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedCloudWorkspace');
  }

  return seed;
}

export async function saveCloudClient(client: ClientRecord, isNew: boolean): Promise<void> {
  const path = `clients/${client.id}`;
  try {
    const payload = {
      ownerId: client.ownerId,
      name: client.name,
      company: client.company,
      email: client.email,
      phone: client.phone ?? '',
      status: client.status,
      paymentTermsDays: client.paymentTermsDays,
      hourlyRate: client.hourlyRate ?? 0,
      portalToken: client.portalToken,
      notes: client.notes ?? '',
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'clients', client.id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'clients', client.id), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudClient(clientId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clients/${clientId}`);
  }
}

export async function saveCloudInvoice(invoice: InvoiceRecord, isNew: boolean): Promise<void> {
  const path = `invoices/${invoice.id}`;
  try {
    const payload = {
      ownerId: invoice.ownerId,
      clientId: invoice.clientId,
      clientName: invoice.clientName,
      clientCompany: invoice.clientCompany,
      invoiceNumber: invoice.invoiceNumber,
      title: invoice.title,
      status: invoice.status,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      ...(invoice.paidDate ? { paidDate: invoice.paidDate } : {}),
      subtotal: invoice.subtotal,
      taxRate: invoice.taxRate,
      taxAmount: invoice.taxAmount,
      totalAmount: invoice.totalAmount,
      lineItems: invoice.lineItems,
      notes: invoice.notes ?? '',
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'invoices', invoice.id), {
        ...payload,
        reminderCount: invoice.reminderCount,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'invoices', invoice.id), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudInvoice(invoiceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'invoices', invoiceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `invoices/${invoiceId}`);
  }
}

export async function saveCloudReminderDispatch(
  log: ReminderLogRecord,
  updatedInvoice: InvoiceRecord,
): Promise<void> {
  try {
    await setDoc(doc(db, 'reminderLogs', log.id), {
      ownerId: log.ownerId,
      invoiceId: log.invoiceId,
      invoiceNumber: log.invoiceNumber,
      clientId: log.clientId,
      clientName: log.clientName,
      ruleType: log.ruleType,
      channel: log.channel,
      recipientEmail: log.recipientEmail,
      subject: log.subject,
      messagePreview: log.messagePreview,
      status: log.status,
      sentAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'invoices', updatedInvoice.id), {
      status: updatedInvoice.status,
      reminderCount: updatedInvoice.reminderCount,
      lastRemindedAt: updatedInvoice.lastRemindedAt ?? new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reminderLogs/${log.id}`);
  }
}

export async function saveCloudSettings(settings: UserWorkspaceSettings): Promise<void> {
  const path = `users/${settings.uid}`;
  try {
    await updateDoc(doc(db, 'users', settings.uid), {
      studioName: settings.studioName,
      ownerName: settings.ownerName,
      ownerEmail: settings.ownerEmail,
      currency: settings.currency,
      defaultTaxRate: settings.defaultTaxRate,
      defaultPaymentTermsDays: settings.defaultPaymentTermsDays,
      reminderEnabled: settings.reminderEnabled,
      reminderDaysBefore: settings.reminderDaysBefore,
      reminderDaysAfter: settings.reminderDaysAfter,
      reminderTemplateSubject: settings.reminderTemplateSubject,
      reminderTemplateBody: settings.reminderTemplateBody,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertCloudPortal(portal: PortalWorkspaceRecord, isNew: boolean): Promise<void> {
  const path = `portals/${portal.portalToken}`;
  try {
    const payload = {
      ownerId: portal.ownerId,
      clientId: portal.clientId,
      clientCompany: portal.clientCompany,
      studioName: portal.studioName,
      projectTitle: portal.projectTitle,
      welcomeNote: portal.welcomeNote ?? '',
      allowClientUploads: portal.allowClientUploads,
      invoiceSummaries: portal.invoiceSummaries,
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'portals', portal.portalToken), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'portals', portal.portalToken), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveCloudPortalFile(file: PortalFileRecord): Promise<void> {
  const path = `portals/${file.portalToken}/files/${file.id}`;
  try {
    await setDoc(doc(db, 'portals', file.portalToken, 'files', file.id), {
      ownerId: file.ownerId,
      portalToken: file.portalToken,
      fileName: file.fileName,
      category: file.category,
      sizeBytes: file.sizeBytes,
      mimeType: file.mimeType,
      summary: file.summary ?? '',
      uploadedBy: file.uploadedBy,
      fileUrl: file.fileUrl ?? '',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudPortalFile(portalToken: string, fileId: string): Promise<void> {
  const path = `portals/${portalToken}/files/${fileId}`;
  try {
    await deleteDoc(doc(db, 'portals', portalToken, 'files', fileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchPublicPortalByToken(
  portalToken: string,
): Promise<{ portal: PortalWorkspaceRecord; files: PortalFileRecord[] } | null> {
  // First check local workspace if running in local preview mode
  const local = loadLocalWorkspace();
  const localPortal = local.portals.find((p) => p.portalToken === portalToken);
  if (localPortal) {
    return {
      portal: localPortal,
      files: local.portalFiles.filter((f) => f.portalToken === portalToken),
    };
  }

  // Otherwise query Firestore by secret token
  try {
    const portalSnap = await getDoc(doc(db, 'portals', portalToken));
    if (!portalSnap.exists()) return null;
    const d = portalSnap.data();
    const portal: PortalWorkspaceRecord = {
      portalToken: portalSnap.id,
      ownerId: d.ownerId,
      clientId: d.clientId,
      clientCompany: d.clientCompany,
      studioName: d.studioName,
      projectTitle: d.projectTitle,
      welcomeNote: d.welcomeNote ?? '',
      allowClientUploads: Boolean(d.allowClientUploads),
      invoiceSummaries: Array.isArray(d.invoiceSummaries) ? d.invoiceSummaries : [],
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
    const filesSnap = await getDocs(
      query(collection(db, 'portals', portalToken, 'files'), limit(50)),
    );
    const files: PortalFileRecord[] = filesSnap.docs.map((fDoc) => {
      const fd = fDoc.data();
      return {
        id: fDoc.id,
        ownerId: fd.ownerId,
        portalToken: fd.portalToken,
        fileName: fd.fileName,
        category: fd.category,
        sizeBytes: fd.sizeBytes,
        mimeType: fd.mimeType,
        summary: fd.summary ?? '',
        uploadedBy: fd.uploadedBy,
        fileUrl: fd.fileUrl ?? '',
        createdAt: toIsoString(fd.createdAt),
      };
    });
    return { portal, files };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `portals/${portalToken}`);
  }
}
