# Security Specification — Beacon Hall Pass

## 1. Data Invariants
1. **Verified Identity & Domain Boundary**: No unauthenticated or unverified email (`email_verified == false`) user may read or write any collection. When `schoolConfig/main.strictDomainEnforcement == true` and `allowedDomain != ""`, non-matching email domains are denied at the database layer.
2. **No Self-Escalation to Admin**: Standard users cannot write `role: 'admin'` in `users/{uid}`, `facultyPublic/{uid}`, or create `admins/{uid}` unless they are the bootstrapped admin or explicitly pre-authorized in `staffDirectory` by an existing Admin.
3. **PII Isolation**: User emails in `users/{uid}` and `staffDirectory/{emailKey}` are readable only by the document owner or an Admin. Cross-faculty coordination uses `facultyPublic/{uid}` (no emails).
4. **Teacher Ownership & Campus-Wide Active Monitoring**: Teachers can list `active` passes campus-wide and their own historical passes, can create passes only with `teacherUid == request.auth.uid`, and can return/escalate active passes. Only Admins can delete passes, view full historical logs for other teachers, or edit school-wide config/destinations.
5. **Terminal State Locking**: Returned/closed passes (`status in ['returned', 'overtime_closed']`) cannot be reopened or mutated by non-Admins.
6. **Temporal & Structural Integrity**: All IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), all strings enforce explicit `.size()` bounds, all keys match strict `hasAll`/`hasOnly` sets, and `createdAt`/`updatedAt` timestamps must equal `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Email Spoof**: Write to `passes` with `email_verified: false`.
2. **Self-Admin Escalation**: Teacher writes `users/{uid}` with `role: 'admin'` or creates `admins/{uid}`.
3. **Role Mutation on Update**: Teacher updates own `users/{uid}` changing `role` from `'teacher'` to `'admin'`.
4. **Shadow Field Injection**: Create `passes/{id}` with extra ghost field `isVerified: true`.
5. **Teacher Impersonation**: Teacher creates `passes/{id}` with `teacherUid` set to another teacher's UID.
6. **Terminal State Reopen**: Teacher updates a `'returned'` pass back to `'active'`.
7. **ID Poisoning**: Create document with 1KB invalid ID containing slashes or special characters.
8. **String Exhaustion**: Create `passes/{id}` with 20KB `adminNote` exceeding 300-char limit.
9. **Client Timestamp Forgery**: Create `passes/{id}` with backdated `issuedAt` != `request.time`.
10. **PII Scraping**: Teacher attempts `get` or `list` on another teacher's `users/{otherUid}` document.
11. **Unauthorized Config Tampering**: Teacher attempts to update `schoolConfig/main` or `destinations/{id}`.
12. **Domain Bypass**: User outside `allowedDomain` attempts read/write while `strictDomainEnforcement == true`.
