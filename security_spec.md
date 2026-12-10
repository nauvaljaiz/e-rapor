# Security Specification: e-Rapor SD Kurikulum Merdeka

## 1. Data Invariants
1. **Verified User Gate**: All reads and writes require an authenticated user with `request.auth.token.email_verified == true`.
2. **Single-School Auto-Join & Per-Subject Teacher Responsibility Gate**: The application operates on a single shared school workspace (`/schools/main_school`). Any verified Google account automatically registers as a `teacher` member in `/schools/main_school/members/{uid}` with empty `assignedSubjectIds: []` (self-registration cannot escalate `role` or self-assign subjects). Regular teachers can read school metadata and students, can create/update/delete subjects they personally authored (`authorId == request.auth.uid`), and can only read and write `/schools/main_school/grades` for subjects they authored or that are explicitly assigned to them in `assignedSubjectIds` (and matching `assignedRombels` when configured). Global Admins (`nauvaljaiz.hk@gmail.com` or `/admins/{uid}`) retain full read/write access across all subjects, students, settings, and teacher assignments.
3. **Immutable Ownership & Timestamps**: `ownerId` / `authorId` and `createdAt` cannot be modified after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update. Admin edits preserve `authorId` and may stamp `updatedBy == request.auth.uid`.
4. **Score, Subject & Attendance Boundaries**: Attendance counts (`sakit`, `ijin`, `alfa`) must be integers in `[0, 365]`. All participation (`keaktifan`, `sikap`), formative (`tp1..tp10`), and summative (`slm1..slm8`, `sas`) scores, when provided (non-null), must be integers in `[0, 100]`. Subject `tpCount` must be `1..10`, `slmCount` must be `0..8`, and `rombels` must contain 1–60 valid rombel codes.
5. **Rombel & ID Validation**: Every document ID must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`, and `rombel` must match `^[1-6][A-Z0-9]{1,9}$`.
6. **Strict Key Allowlists**: Every document creation enforces `keys().hasAll(...)` and `keys().hasOnly(...)`, and every update enforces `diff(existing()).affectedKeys().hasOnly(...)` to block shadow fields.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting to create `/schools/school1`.
2. **Owner Spoofing on School Create**: Setting `ownerId` to another user's UID when creating `/schools/school1` as a non-admin.
3. **Self-Assigned Admin Escalation**: Non-admin user writing `/admins/attackerUid` or `/schools/school1/members/attackerUid` with `role: "admin"`.
4. **Shadow Field Injection on Student**: Creating `/schools/school1/students/s1` with extra ghost field `isApproved: true`.
5. **Out-of-Range Grade Poisoning**: Writing `tp1: 150` or `sas: -5` to `/schools/school1/grades/g1`.
6. **Negative Attendance Tampering**: Writing `alfa: -10` to `/schools/school1/grades/g1`.
7. **Invalid Rombel Format**: Writing `rombel: "9Z"` to `/schools/school1/students/s1`.
8. **1MB String Resource Poisoning**: Writing `name` of 2000 characters or `studentId` with invalid characters `../etc/passwd`.
9. **Client Timestamp Forgery**: Creating a grade with `createdAt` set to a past ISO string instead of server `request.time`.
10. **Immutable `createdAt` or `updatedBy` Spoofing**: Updating `/schools/school1/grades/g1` while altering `createdAt` or setting `updatedBy` to another UID.
11. **Cross-School Unauthorized Read/List**: Non-admin User B listing `/schools/schoolA/students` or `/schools/schoolA/grades` without membership in `schoolA`.
12. **Blanket School List Scraping**: Non-admin listing `/schools` when `resource.data.ownerId != request.auth.uid`.
