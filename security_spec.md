# FreelancerHub Security Specification

## Data Invariants
1. Every `/users/{userId}` document belongs exclusively to `request.auth.uid == userId` with verified email.
2. Every `/clients/{clientId}`, `/invoices/{invoiceId}`, and `/reminderLogs/{logId}` document belongs strictly to `ownerId == request.auth.uid`. List queries require `resource.data.ownerId == request.auth.uid`.
3. Every `/invoices/{invoiceId}` creation verifies that `clientId` references an existing `/clients/{clientId}` owned by `request.auth.uid`.
4. Every `/reminderLogs/{logId}` creation verifies that `invoiceId` references an existing `/invoices/{invoiceId}` owned by `request.auth.uid`.
5. `/portals/{portalToken}` documents contain zero PII (no email, phone, or physical address), prohibit `list` queries completely, and require an unguessable token ID (`>= 20` chars) for `get`.
6. `/portals/{portalToken}/files/{fileId}` enforces parent portal existence and allows client uploads only when the parent portal has `allowClientUploads == true` and `uploadedBy == 'client'`.
7. All `createdAt` / `updatedAt` / `sentAt` timestamps are validated against `request.time`.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/clients/{clientId}` -> PERMISSION_DENIED
2. Blanket list of `/clients` without owner filter -> PERMISSION_DENIED
3. Creating `/clients/{clientId}` with `ownerId` set to another user's UID -> PERMISSION_DENIED
4. Creating `/clients/{clientId}` with extra ghost field `isAdmin: true` -> PERMISSION_DENIED
5. Unverified email user attempting to create `/invoices/{invoiceId}` -> PERMISSION_DENIED
6. Creating `/invoices/{invoiceId}` referencing a non-existent or other user's `clientId` -> PERMISSION_DENIED
7. Updating `/invoices/{invoiceId}` to mutate `ownerId` or `createdAt` -> PERMISSION_DENIED
8. Updating a `paid` invoice back to `sent` or mutating its totalAmount -> PERMISSION_DENIED
9. Listing `/portals` collection -> PERMISSION_DENIED
10. Reading `/portals/short` with token length < 20 -> PERMISSION_DENIED
11. Client uploading a file with `uploadedBy: 'freelancer'` or when `allowClientUploads == false` -> PERMISSION_DENIED
12. Creating `/clients/huge_id_...` (> 128 chars) or string > maxLength -> PERMISSION_DENIED
