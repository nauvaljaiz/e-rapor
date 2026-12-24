import test from 'node:test';
import assert from 'node:assert/strict';
import type { SchoolTimetableConfig, TimetablePeriodSlot } from '../types/rapor';
import {
  applyPeriodsToScope,
  chainPeriodsSequentially,
  disableDayOverride,
  enableDayOverride,
  generatePeriods,
  getEffectiveTimetablePeriods,
  getSlotDurationMinutes,
  insertPeriodAfter,
  movePeriod,
  renumberPeriods,
  shiftPeriods,
  sortPeriodsByTime,
  summarizePeriods,
  validatePeriodList,
} from './timetablePeriods';
import {
  convertTimetableToTeachingSchedules,
  detectTimetableConflicts,
} from './timetable';

function makeConfig(periods: TimetablePeriodSlot[]): SchoolTimetableConfig {
  return {
    id: '2026-2027_sem1',
    academicYear: '2026/2027',
    semester: '1',
    meta: { wakaKurikulumName: 'Waka', scheduleDate: '2026-12-24' },
    activeDays: [1, 2, 3, 4, 5],
    periods,
    curriculumTargetJp: {},
    teacherLoads: [],
    cells: {},
  };
}

test('generatePeriods builds opening, lessons, and breaks sequentially with accurate durations', () => {
  const generated = generatePeriods({
    startTime: '07:00',
    lessonMinutes: 35,
    lessonCount: 6,
    opening: { minutes: 30, label: 'UPACARA', sessionType: 'ceremony' },
    breaks: [
      { afterLesson: 3, minutes: 15, label: 'ISTIRAHAT 1' },
    ],
  });

  // 1 opening + 6 lessons + 1 break = 8 slots
  assert.equal(generated.length, 8);
  assert.equal(generated[0].startTime, '07:00');
  assert.equal(generated[0].endTime, '07:30');
  assert.equal(generated[0].isBreak, true);
  assert.equal(generated[0].sessionType, 'ceremony');
  assert.equal(generated[4].startTime, '09:15');
  assert.equal(generated[4].endTime, '09:30');
  assert.equal(generated[4].label, 'ISTIRAHAT 1');
  assert.equal(generated[7].endTime, '11:15');

  const summary = summarizePeriods(generated);
  assert.equal(summary.lessonCount, 6);
  assert.equal(summary.lessonMinutes, 210);
  assert.equal(summary.breakCount, 1);
  assert.equal(summary.breakMinutes, 15);
  assert.equal(summary.otherCount, 1);
  assert.equal(summary.dayStart, '07:00');
  assert.equal(summary.dayEnd, '11:15');
});

test('validatePeriodList detects invalid ranges, overlaps, and gaps cleanly', () => {
  const slots: TimetablePeriodSlot[] = [
    { periodNo: 1, startTime: '07:00', endTime: '07:45', isBreak: false },
    { periodNo: 2, startTime: '07:30', endTime: '08:15', isBreak: false }, // overlap 15m
    { periodNo: 3, startTime: '08:30', endTime: '08:10', isBreak: false }, // gap + invalid_range
    { periodNo: 4, startTime: '09:00', endTime: '09:40', isBreak: false, isActive: false }, // skipped
  ];
  const issues = validatePeriodList(slots);
  assert.ok(issues.some((i) => i.periodNo === 2 && i.kind === 'overlap'));
  assert.ok(issues.some((i) => i.periodNo === 3 && i.kind === 'invalid_range'));
  assert.ok(issues.some((i) => i.periodNo === 3 && i.kind === 'gap'));
  assert.ok(!issues.some((i) => i.periodNo === 4));
});

test('shiftPeriods and chainPeriodsSequentially adjust all slot times while preserving durations', () => {
  const base: TimetablePeriodSlot[] = [
    { periodNo: 1, startTime: '07:00', endTime: '07:35', isBreak: false },
    { periodNo: 2, startTime: '07:50', endTime: '08:30', isBreak: false }, // gap 15m
  ];

  const shifted = shiftPeriods(base, 15);
  assert.equal(shifted[0].startTime, '07:15');
  assert.equal(shifted[0].endTime, '07:50');
  assert.equal(shifted[1].startTime, '08:05');
  assert.equal(shifted[1].endTime, '08:45');

  const chained = chainPeriodsSequentially(base);
  assert.equal(chained[0].startTime, '07:00');
  assert.equal(chained[0].endTime, '07:35');
  assert.equal(chained[1].startTime, '07:35');
  assert.equal(getSlotDurationMinutes(chained[1]), 40);
});

test('applyPeriodsToScope remaps cells and unavailableSlots safely when sorting & renumbering', () => {
  const base: TimetablePeriodSlot[] = [
    { periodNo: 1, startTime: '08:00', endTime: '08:40', isBreak: false },
    { periodNo: 2, startTime: '07:00', endTime: '07:40', isBreak: false },
    { periodNo: 3, startTime: '07:40', endTime: '08:00', isBreak: true, label: 'ISTIRAHAT' },
  ];
  let cfg = makeConfig(base);
  cfg.cells['1_1_4A'] = { kind: 'lesson', subjectId: 'mtk', teacherUid: 't1', teacherName: 'Guru A' };
  cfg.cells['1_2_4A'] = { kind: 'lesson', subjectId: 'ipa', teacherUid: 't2', teacherName: 'Guru B' };
  cfg.teacherAvailability = {
    t1: { teacherUid: 't1', availableDays: [1, 2, 3, 4, 5], unavailableSlots: ['1_1', '5_2'] },
  };

  const sorted = sortPeriodsByTime(base);
  const { periods: renumbered, mapping } = renumberPeriods(sorted);
  cfg = applyPeriodsToScope(cfg, 'default', renumbered, mapping);

  // Old periodNo 2 (07:00) -> 1, old 3 (07:40) -> 2, old 1 (08:00) -> 3
  assert.equal(cfg.cells['1_1_4A']?.subjectId, 'ipa');
  assert.equal(cfg.cells['1_3_4A']?.subjectId, 'mtk');
  assert.deepEqual(cfg.teacherAvailability?.t1.unavailableSlots, ['1_3', '5_1']);
});

test('insertPeriodAfter and movePeriod manipulate order cleanly with unique periodNos', () => {
  const base: TimetablePeriodSlot[] = [
    { periodNo: 1, startTime: '07:00', endTime: '07:35', isBreak: false },
    { periodNo: 2, startTime: '07:35', endTime: '08:10', isBreak: false },
  ];
  const withInserted = insertPeriodAfter(base, 1, 'break', 15);
  assert.equal(withInserted.length, 3);
  assert.equal(withInserted[1].periodNo, 3);
  assert.equal(withInserted[1].startTime, '07:35');
  assert.equal(withInserted[1].endTime, '07:50');
  assert.equal(withInserted[1].isBreak, true);

  const moved = movePeriod(withInserted, 3, -1);
  assert.equal(moved[0].periodNo, 3);
});

test('dayPeriodOverrides isolate Friday custom schedule in conflicts, sync, and effective helpers', () => {
  const base: TimetablePeriodSlot[] = [
    { periodNo: 1, startTime: '07:00', endTime: '07:40', isBreak: false },
    { periodNo: 2, startTime: '07:40', endTime: '08:20', isBreak: false },
  ];
  let cfg = makeConfig(base);
  cfg = enableDayOverride(cfg, 5); // Friday
  cfg.dayPeriodOverrides![5] = [
    { periodNo: 1, startTime: '07:00', endTime: '07:30', isBreak: false },
    { periodNo: 2, startTime: '07:30', endTime: '08:00', isBreak: true, label: 'SENAM' },
    { periodNo: 3, startTime: '08:00', endTime: '08:30', isBreak: false, isActive: false },
  ];
  cfg.cells['5_1_4A'] = { kind: 'lesson', subjectId: 'mtk', teacherUid: 't1', teacherName: 'Guru A' };
  // Slot 2 on Friday is a break -> must NOT trigger conflict on Friday even if two classes exist
  cfg.cells['5_2_4A'] = { kind: 'lesson', subjectId: 'mtk', teacherUid: 't1', teacherName: 'Guru A' };
  cfg.cells['5_2_4B'] = { kind: 'lesson', subjectId: 'mtk', teacherUid: 't1', teacherName: 'Guru A' };
  // Monday slot 2 is a real lesson -> DOES trigger conflict
  cfg.cells['1_2_4A'] = { kind: 'lesson', subjectId: 'mtk', teacherUid: 't1', teacherName: 'Guru A' };
  cfg.cells['1_2_4B'] = { kind: 'lesson', subjectId: 'mtk', teacherUid: 't1', teacherName: 'Guru A' };

  assert.equal(getEffectiveTimetablePeriods(cfg, 5).length, 2); // inactive slot 3 excluded
  assert.equal(getEffectiveTimetablePeriods(cfg, 5, true).length, 3);

  const { conflicts } = detectTimetableConflicts(cfg, ['4A', '4B']);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].day, 1);

  const schedules = convertTimetableToTeachingSchedules({ config: cfg, rombels: ['4A', '4B'] });
  const fri4A = schedules.find((s) => s.dayOfWeek === 5 && s.rombel === '4A');
  assert.ok(fri4A);
  assert.equal(fri4A.startTime, '07:00');
  assert.equal(fri4A.endTime, '07:30'); // uses Friday override!

  // Reverting override removes cells referencing periodNos absent from default
  cfg.cells['5_3_4A'] = { kind: 'lesson', subjectId: 'mtk', teacherUid: 't1', teacherName: 'Guru A' };
  const reverted = disableDayOverride(cfg, 5);
  assert.equal(reverted.dayPeriodOverrides?.[5], undefined);
  assert.equal(reverted.cells['5_3_4A'], undefined);
  assert.equal(reverted.cells['5_1_4A']?.subjectId, 'mtk');
});
