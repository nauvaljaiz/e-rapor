# Security Specification: e-Rapor SD Kurikulum Merdeka

## 1. Data Invariants
1. **Verified User Gate**: All reads and writes require an authenticated user with `request.auth.token.email_verified == true`.
2. **Role-Scoped School & Student Access**: Verified school members (`canAccessSchool(schoolId)`) can read/list shared school settings (`schools/{schoolId}`) and student rosters (`schools/{schoolId}/students`) as well as read/write their subjects, grades, and notes. Creating/updating/deleting school settings (`schools/{schoolId}`) and student records (`schools/{schoolId}/students/{studentId}`) on the primary workspace (`/schools/main_school`) is strictly restricted to Admin accounts (`isAdmin()`). Global Admins (`nauvaljaiz.hk@gmail.com` or `/admins/{uid}`) retain exclusive authority over `/admins`, school deletion, and managing other members' roles.
3. **Immutable Ownership & Timestamps**: `ownerId` / `authorId` and `createdAt` (when present) cannot be modified after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update. Edits may stamp `updatedBy == request.auth.uid`.
4. **Score, Subject & Attendance Boundaries**: Attendance counts (`sakit`, `ijin`, `alfa`) must be integers in `[0, 365]`. All participation (`keaktifan`, `sikap`), formative (`tp1..tp10`), and summative (`slm1..slm8`, `sts`, `sas`) scores, when provided (non-null), must be numbers in `[0, 100]`. Subject `tpCount` must be `1..10`, `slmCount` must be `0..8`, and `rombels` must contain up to 60 valid rombel codes.
5. **ID & Field Length Validation**: Every document ID must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`, and every string field enforces a bounded `.size()` limit.
6. **Key Allowlists & Update Resilience**: Document creation enforces `keys().hasAll(...)` and `keys().hasOnly(...)`, while updates validate present fields and enforce `diff(existing()).affectedKeys().hasOnly(...)` so bulk/mass updates succeed even on older documents.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting to create `/schools/school1`.
2. **Owner Spoofing on School Create**: Setting `ownerId` to another user's UID when creating `/schools/school1` as a non-admin.
3. **Self-Assigned Admin Escalation**: Non-admin user writing `/admins/attackerUid` or `/schools/main_school/members/attackerUid` with `role: "admin"`.
4. **Shadow Field Injection on Student**: Creating `/schools/main_school/students/s1` with extra ghost field `isApproved: true`.
5. **Out-of-Range Grade Poisoning**: Writing `tp1: 150` or `sas: -5` to `/schools/main_school/grades/g1`.
6. **Negative Attendance Tampering**: Writing `alfa: -10` to `/schools/main_school/grades/g1`.
7. **Overlong Rombel Poisoning**: Writing `rombel` exceeding 32 characters to `/schools/main_school/students/s1`.
8. **1MB String Resource Poisoning**: Writing `name` of 2000 characters or `studentId` with invalid characters `../etc/passwd`.
9. **Client Timestamp Forgery**: Creating a grade with `createdAt` set to a past ISO string instead of server `request.time`.
10. **Immutable `createdAt` or `updatedBy` Spoofing**: Updating `/schools/main_school/grades/g1` while altering `createdAt` or setting `updatedBy` to another UID as a non-admin.
11. **Cross-School Unauthorized Read/List**: Non-admin User B listing `/schools/schoolA/students` or `/schools/schoolA/grades` without membership in `schoolA`.
12. **Blanket School List Scraping**: Non-admin listing `/schools` when `resource.data.ownerId != request.auth.uid`.
