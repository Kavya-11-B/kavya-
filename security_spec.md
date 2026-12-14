# MedNER Security Specification & Threat Model

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `users/{userId}`, `prescriptions/{recordId}`, and `symptomAssessments/{assessmentId}` document belongs to a single authenticated, email-verified user (`request.auth.uid`). No cross-user reads, list queries, updates, or deletes are ever permitted.
2. **PII Isolation**: `users/{userId}` stores email and sensitive medical history (allergies, pregnancy status). `allow list` is explicitly `false` on `/users`, and `allow get` strictly requires `request.auth.uid == userId`.
3. **Immutable Identity & Timestamps**: `uid` / `userId` and `createdAt` can never be changed after creation. `createdAt` and `updatedAt` must equal `request.time` (server timestamps).
4. **Strict Key Allowlists & Bounded Payloads**: Every `create` verifies `hasAll` and `hasOnly` with exact property lists; every `update` uses `affectedKeys().hasOnly(...)` and re-runs `isValid[Entity](incoming())`. Every string has `.size()` bounds and every array has `.size() <= MAX` bounds.
5. **Path ID Hardening**: All document IDs (`userId`, `recordId`, `assessmentId`) must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$` and `<= 128` chars) on single-document operations.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `request.auth == null` attempting `get` or `create` on `/prescriptions/rec1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `request.auth.token.email_verified == false` attempting `create` on `/users/uid1` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: Authenticated user `uidA` creating `/prescriptions/rec1` with `userId: "uidB"` -> `PERMISSION_DENIED`.
4. **Cross-User Read (`get`)**: User `uidA` reading `/users/uidB` or `/symptomAssessments/assessOwnedByB` -> `PERMISSION_DENIED`.
5. **Blanket List Query Scraping**: User `uidA` listing `/prescriptions` without `where("userId", "==", "uidA")` -> `PERMISSION_DENIED`.
6. **Users Collection Enumeration**: User `uidA` calling `list` on `/users` -> `PERMISSION_DENIED`.
7. **Shadow / Ghost Field Injection**: User `uidA` creating `/prescriptions/rec1` with extra field `isDoctorApproved: true` -> `PERMISSION_DENIED` via `hasOnly`.
8. **Shadow Update / Owner Hijack**: User `uidA` updating `/prescriptions/rec1` to alter `userId` or `createdAt` -> `PERMISSION_DENIED`.
9. **Value / Type Poisoning on Update**: User `uidA` updating `patientNotes` on `/prescriptions/rec1` with a boolean or a 2,000-char string -> `PERMISSION_DENIED` via `isValidPrescriptionRecord`.
10. **Path ID Poisoning**: User `uidA` writing to `/prescriptions/bad$id*with!invalidchars` or a 500-char ID -> `PERMISSION_DENIED` via `isValidId`.
11. **Timestamp Forgery**: User `uidA` creating `/symptomAssessments/a1` with backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
12. **Array Exhaustion ("Denial of Wallet")**: User `uidA` creating `/prescriptions/rec1` with 100 items in `medications` or `diseases` -> `PERMISSION_DENIED` via `.size()` caps.
