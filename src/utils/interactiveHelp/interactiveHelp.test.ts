import test from 'node:test';
import assert from 'node:assert/strict';
import type { AssistantContext } from '../assistantKnowledge';
import {
  advanceGuideStepAction,
  applyGuideChecklistToggle,
  applyTodoChecklistToggle,
  createInitialConversation,
  handleDiagnosticOptionChoice,
  handleTroubleshootingVerificationChoice,
  processUserMessageInConversation,
  selectRoleFocusInConversation,
  startGuideInConversation,
} from './assistantOrchestrator';
import {
  deleteSingleConversation,
  groupConversationsByDate,
  reconcileConversationsWithCatalog,
  renameConversation,
  searchConversations,
} from './chatHistoryManager';
import { computeChecklistProgress } from './checklistEngine';
import { getGuideById, GUIDES_CATALOG } from './guidesCatalog';
import {
  createInMemoryStorageAdapter,
  getAccountStorageKey,
  loadHelpAssistantStorage,
  saveHelpAssistantStorage,
} from './localStorageRepository';
import { resolveUserRoleContext } from './roleResolver';
import {
  createTodoFromGuide,
  filterTodos,
  updateTodoNote,
  updateTodoPriority,
  updateTodoStatus,
} from './todoManager';
import { getTroubleshootingById } from './troubleshootingCatalog';
import {
  buildSanitizedIssueReport,
  formatIssueReportForCopy,
  sanitizeReportText,
} from './troubleshootingEngine';
import { FAQ_CATALOG } from './faqCatalog';

const TEACHER_CTX: AssistantContext = {
  screen: 'workspace',
  activeTab: 'gradebook',
  role: 'teacher',
  userId: 'uid_teacher_1',
  userName: 'Siti Aminah',
  schoolName: 'SDN 01 Nusantara',
  selectedRombel: '4A',
  selectedSubjectName: 'Matematika',
  selectedSemester: '1',
  studentCount: 28,
  subjectCount: 2,
};

const ADMIN_CTX: AssistantContext = {
  screen: 'workspace',
  activeTab: 'students',
  role: 'admin',
  userId: 'uid_admin_1',
  userName: 'Kepala Operator',
  schoolName: 'SDN 01 Nusantara',
  selectedSemester: '1',
  studentCount: 160,
  subjectCount: 9,
};

const GUEST_CTX: AssistantContext = {
  screen: 'login',
  role: 'guest',
};

test('RoleResolver auto-detects logged-in teacher/admin and prompts guest', () => {
  const guestRes = resolveUserRoleContext(GUEST_CTX);
  assert.equal(guestRes.isAutoDetected, false);
  assert.equal(guestRes.authRole, 'guest');

  const teacherRes = resolveUserRoleContext(TEACHER_CTX);
  assert.equal(teacherRes.isAutoDetected, true);
  assert.equal(teacherRes.authRole, 'teacher');
  assert.ok(teacherRes.allowedFocusOptions.every((o) => o.focus !== 'admin'));

  const adminRes = resolveUserRoleContext(ADMIN_CTX);
  assert.equal(adminRes.isAutoDetected, true);
  assert.equal(adminRes.authRole, 'admin');
  assert.ok(adminRes.allowedFocusOptions.some((o) => o.focus === 'admin'));
});

test('Scenario A: Teacher Grading Guide, checklist progress, required step protection, pause/resume & completion', () => {
  let conv = createInitialConversation(TEACHER_CTX, '2026-12-13T08:00:00.000Z');
  assert.match(conv.messages[0].content, /Bapak\/Ibu Siti Aminah/);
  assert.equal(conv.roleContext, 'guru_mapel');

  // Ask how to input grades with step-by-step phrasing
  const q1 = processUserMessageInConversation({
    conv,
    userText: 'Saya ingin panduan langkah demi langkah menginput nilai siswa',
    context: TEACHER_CTX,
    todos: [],
    nowIso: '2026-12-13T08:01:00.000Z',
  });
  conv = q1.conv;
  let todos = q1.todos;
  assert.equal(conv.activeGuide?.guideId, 'guide-guru-input-nilai');
  assert.equal(conv.activeGuide?.currentStepIndex, 0);

  // Required step 1 cannot be skipped or advanced while required items unchecked
  const skipAttempt = advanceGuideStepAction({
    conv,
    todos,
    action: 'skip',
    context: TEACHER_CTX,
  });
  assert.ok(skipAttempt.warningMessage);
  assert.equal(skipAttempt.conv.activeGuide?.currentStepIndex, 0);

  const nextUncheckedAttempt = advanceGuideStepAction({
    conv,
    todos,
    action: 'next_only',
    context: TEACHER_CTX,
  });
  assert.ok(nextUncheckedAttempt.warningMessage);
  assert.equal(nextUncheckedAttempt.conv.activeGuide?.currentStepIndex, 0);

  // Create To-Do mid-guide and toggle first checklist item
  const guideDef = getGuideById('guide-guru-input-nilai')!;
  const todo = createTodoFromGuide({
    guide: guideDef,
    guideSession: conv.activeGuide,
    conversationId: conv.id,
  });
  todos = [todo];

  const toggled = applyGuideChecklistToggle({
    conv,
    todos,
    itemId: 'gn-chk-rombel',
  });
  conv = toggled.conv;
  todos = toggled.todos;
  assert.equal(todos[0].status, 'sedang_dikerjakan');
  assert.equal(todos[0].checklist.find((c) => c.id === 'gn-chk-rombel')?.done, true);

  // Pause mid-guide with "nanti saja"
  const pausedRes = processUserMessageInConversation({
    conv,
    userText: 'nanti saja',
    context: TEACHER_CTX,
    todos,
  });
  conv = pausedRes.conv;
  todos = pausedRes.todos;
  assert.equal(conv.activeGuide?.status, 'paused');

  // Ask contextual troubleshooting mid-guide ("kenapa tabel nilai kosong?")
  const midTs = processUserMessageInConversation({
    conv,
    userText: 'kenapa tabel nilai kosong?',
    context: TEACHER_CTX,
    todos,
  });
  conv = midTs.conv;
  assert.equal(conv.activeTroubleshooting?.troubleshootingId, 'ts-tabel-nilai-kosong');

  // Resume guide and complete all 4 steps
  const resumed = advanceGuideStepAction({
    conv,
    todos,
    action: 'resume',
    context: TEACHER_CTX,
  });
  conv = resumed.conv;
  assert.equal(conv.activeGuide?.status, 'active');

  for (let i = 0; i < guideDef.steps.length; i++) {
    const stepAdvance = advanceGuideStepAction({
      conv,
      todos,
      action: 'next_mark_done',
      context: TEACHER_CTX,
    });
    conv = stepAdvance.conv;
    todos = stepAdvance.todos;
  }

  assert.equal(conv.activeGuide?.status, 'completed');
  assert.equal(todos[0].status, 'selesai');
  const prog = computeChecklistProgress(todos[0].checklist);
  assert.equal(prog.percent, 100);
});

test('Scenario B & C: Admin Bulk Import Risk Warning + Troubleshooting Q&A, Verification & Sanitized Issue Report', () => {
  let conv = createInitialConversation(ADMIN_CTX);
  const startImp = startGuideInConversation({
    conv,
    guideId: 'guide-admin-impor-siswa',
    context: ADMIN_CTX,
    todos: [],
  });
  conv = startImp.conv;
  assert.equal(startImp.blockedByPermission, false);
  assert.equal(conv.activeGuide?.guideId, 'guide-admin-impor-siswa');

  // Advance steps 1 -> 2 -> step 3 requires risk confirmation before marking done
  conv = advanceGuideStepAction({ conv, todos: [], action: 'next_mark_done', context: ADMIN_CTX }).conv;
  conv = advanceGuideStepAction({ conv, todos: [], action: 'next_mark_done', context: ADMIN_CTX }).conv;
  const riskCheck = advanceGuideStepAction({
    conv,
    todos: [],
    action: 'next_mark_done',
    context: ADMIN_CTX,
  });
  assert.ok(riskCheck.requiresRiskConfirmation);
  assert.match(riskCheck.requiresRiskConfirmation!.warningText, /Ganti seluruh data siswa/);

  // Confirm risk completes guide
  const confirmed = advanceGuideStepAction({
    conv: riskCheck.conv,
    todos: [],
    action: 'next_mark_done',
    acknowledgeRisk: true,
    context: ADMIN_CTX,
  });
  assert.equal(confirmed.conv.activeGuide?.status, 'completed');

  // Scenario C: Unsaved grades troubleshooting Q&A -> fix -> unresolved -> sanitized report
  let tsConv = createInitialConversation(TEACHER_CTX);
  const tsMatch = processUserMessageInConversation({
    conv: tsConv,
    userText: 'Nilai siswa saya sudah diketik tapi tidak tersimpan dan hilang',
    context: TEACHER_CTX,
    todos: [],
  });
  tsConv = tsMatch.conv;
  assert.equal(tsConv.activeTroubleshooting?.troubleshootingId, 'ts-nilai-tidak-tersimpan');

  tsConv = handleDiagnosticOptionChoice({
    conv: tsConv,
    optionId: 'opt-forgot-btn',
    context: TEACHER_CTX,
  });
  assert.equal(tsConv.activeTroubleshooting?.phase, 'verifying');
  assert.ok(tsConv.messages[tsConv.messages.length - 1].content.includes('Simpan Nilai'));

  tsConv = handleTroubleshootingVerificationChoice({
    conv: tsConv,
    resolved: false,
  });
  assert.equal(tsConv.activeTroubleshooting?.phase, 'escalated');

  const tsDef = getTroubleshootingById('ts-nilai-tidak-tersimpan')!;
  const report = buildSanitizedIssueReport({
    context: TEACHER_CTX,
    roleFocus: 'guru_mapel',
    troubleshooting: tsDef,
    troubleshootingSession: tsConv.activeTroubleshooting,
    userSummary: 'Password saya rahasia123 email guru@sekolah.sch.id token Bearer abc123 nilai hilang',
  });
  const reportText = formatIssueReportForCopy(report);
  assert.doesNotMatch(reportText, /guru@sekolah\.sch\.id/);
  assert.doesNotMatch(reportText, /abc123/);
  assert.match(sanitizeReportText('password saya 123'), /\[disensor\]/);
});

test('Scenario D: LocalStorage Persistence, Account Isolation, Corruption Recovery, History Management & To-Do Sync', () => {
  const adapter = createInMemoryStorageAdapter();
  const teacherKey = getAccountStorageKey('uid_teacher_1');
  const adminKey = getAccountStorageKey('uid_admin_1');
  const guestKey = getAccountStorageKey(undefined);

  assert.notEqual(teacherKey.storageKey, adminKey.storageKey);
  assert.notEqual(teacherKey.storageKey, guestKey.storageKey);

  // Create teacher conversation + To-Do
  let tConv = createInitialConversation(TEACHER_CTX, '2026-12-13T09:00:00.000Z');
  tConv = startGuideInConversation({
    conv: tConv,
    guideId: 'guide-guru-input-nilai',
    context: TEACHER_CTX,
    todos: [],
    nowIso: '2026-12-13T09:05:00.000Z',
  }).conv;

  const todo = createTodoFromGuide({
    guide: getGuideById('guide-guru-input-nilai')!,
    guideSession: tConv.activeGuide,
    conversationId: tConv.id,
    priority: 'tinggi',
    userNote: 'Perlu cek kelas 4B',
    nowIso: '2026-12-13T09:05:00.000Z',
  });

  saveHelpAssistantStorage(
    'uid_teacher_1',
    {
      schemaVersion: 1,
      accountKey: teacherKey.accountKey,
      activeConversationId: tConv.id,
      conversations: [tConv],
      todos: [todo],
    },
    adapter,
  );

  // Admin account storage must be completely isolated
  const adminLoaded = loadHelpAssistantStorage('uid_admin_1', adapter);
  assert.equal(adminLoaded.data.conversations.length, 0);
  assert.equal(adminLoaded.data.todos.length, 0);

  // Teacher reload keeps everything intact
  const teacherLoaded = loadHelpAssistantStorage('uid_teacher_1', adapter);
  assert.equal(teacherLoaded.data.conversations.length, 1);
  assert.equal(teacherLoaded.data.todos.length, 1);
  assert.equal(teacherLoaded.data.todos[0].priority, 'tinggi');

  // Toggle To-Do checklist directly & sync back to active guide
  const synced = applyTodoChecklistToggle({
    convList: teacherLoaded.data.conversations,
    todos: teacherLoaded.data.todos,
    todoId: todo.id,
    itemId: 'gn-chk-rombel',
  });
  assert.equal(synced.convList[0].activeGuide?.checklistState['gn-chk-rombel'], true);

  // Update status, priority, note & filter To-Dos
  let modifiedTodo = updateTodoNote(synced.todos[0], 'Sudah cek 4A');
  modifiedTodo = updateTodoPriority(modifiedTodo, 'normal');
  modifiedTodo = updateTodoStatus(modifiedTodo, 'menunggu');
  assert.equal(filterTodos([modifiedTodo], { status: 'menunggu' }).length, 1);
  assert.equal(filterTodos([modifiedTodo], { search: 'Sudah cek 4A' }).length, 1);

  // Date grouping, rename, search, and delete single preserving To-Do
  const oldConv = createInitialConversation(TEACHER_CTX, '2026-11-10T08:00:00.000Z', 'Lama');
  const groups = groupConversationsByDate([tConv, oldConv], new Date('2026-12-13T12:00:00.000Z'));
  assert.equal(groups[0].group, 'Hari ini');
  assert.equal(groups[1].group, 'Bulan sebelumnya');

  const renamed = renameConversation([tConv, oldConv], tConv.id, 'Nilai Kelas 4A');
  assert.equal(searchConversations(renamed, 'Kelas 4A').length, 1);

  const afterDel = deleteSingleConversation({
    conversations: renamed,
    todos: [modifiedTodo],
    activeConversationId: tConv.id,
    targetConversationId: tConv.id,
  });
  assert.equal(afterDel.conversations.length, 1);
  assert.equal(afterDel.todos.length, 1);
  assert.equal(afterDel.todos[0].conversationId, undefined);

  // Corrupted storage recovery never throws
  adapter.setItem(adminKey.storageKey, '{corrupted_json');
  const recovered = loadHelpAssistantStorage('uid_admin_1', adapter);
  assert.equal(recovered.corruptedRecovered, true);
  assert.equal(recovered.data.conversations.length, 0);
});

test('Scenario E: Role Enforcement, Out-of-Scope Honesty & Guide Versioning Migration', () => {
  // Teacher requesting admin role cannot bypass permissions
  let conv = createInitialConversation(TEACHER_CTX);
  conv = selectRoleFocusInConversation(conv, 'admin', TEACHER_CTX);
  assert.notEqual(conv.roleContext, 'admin');
  assert.match(conv.messages[conv.messages.length - 1].content, /dibatasi/);

  // Teacher attempting to start admin-only guides (teachers, settings, students) is blocked cleanly
  for (const adminGuideId of [
    'guide-admin-kelola-guru',
    'guide-admin-setup-awal',
    'guide-admin-impor-siswa',
    'guide-admin-kelola-siswa-manual',
    'guide-reset-pemeliharaan',
  ]) {
    const blockedStart = startGuideInConversation({
      conv,
      guideId: adminGuideId,
      context: TEACHER_CTX,
      todos: [],
    });
    assert.equal(blockedStart.blockedByPermission, true, `Expected ${adminGuideId} to be blocked for teacher`);
    assert.equal(blockedStart.conv.activeGuide?.guideId, undefined);
  }

  // Teacher asking for nonexistent feature ("kirim rapor via WhatsApp otomatis") gets honest answer
  const unsupported = processUserMessageInConversation({
    conv,
    userText: 'Bagaimana cara kirim rapor otomatis lewat WhatsApp ke orang tua?',
    context: TEACHER_CTX,
    todos: [],
  });
  const lastMsg = unsupported.conv.messages[unsupported.conv.messages.length - 1];
  assert.equal(lastMsg.kind, 'fallback');
  assert.match(lastMsg.content, /belum tersedia/i);
  assert.equal(unsupported.shouldSuggestAiFallback, true);

  // Guide version migration preserves existing checklist state
  const targetGuide = getGuideById('guide-guru-input-nilai')!;
  const outdatedConv = {
    ...conv,
    activeGuide: {
      guideId: targetGuide.id,
      guideVersion: 0,
      title: targetGuide.title,
      currentStepIndex: 1,
      status: 'paused' as const,
      checklistState: { 'gn-chk-rombel': true },
      skippedStepIds: [],
      confirmedRiskAck: false,
      startedAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  };
  const reconciled = reconcileConversationsWithCatalog([outdatedConv]);
  assert.equal(reconciled[0].activeGuide?.guideVersion, targetGuide.version);
  assert.equal(reconciled[0].activeGuide?.checklistState['gn-chk-rombel'], true);
  assert.ok(reconciled[0].activeGuide?.versionUpdatedNotice);
});

test('Knowledge Catalog sanity: all FAQs & guides reference valid IDs and allowed roles', () => {
  const guideIds = new Set(GUIDES_CATALOG.map((g) => g.id));
  for (const faq of FAQ_CATALOG) {
    if (faq.relatedGuideId) {
      assert.ok(guideIds.has(faq.relatedGuideId), `Missing guide ${faq.relatedGuideId}`);
    }
    if (faq.relatedTroubleshootingId) {
      assert.ok(
        Boolean(getTroubleshootingById(faq.relatedTroubleshootingId)),
        `Missing troubleshooting ${faq.relatedTroubleshootingId}`,
      );
    }
  }
});
