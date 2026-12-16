import test from 'node:test';
import assert from 'node:assert/strict';
import type { GradingConfig, SubjectInfo } from '../types/rapor';
import {
  getKktpCellHeaderTooltip,
  getSlmHeaderTooltip,
  getStaticColumnTooltip,
  getTpAverageHeaderTooltip,
  getTpHeaderTooltip,
} from './gradebookTooltips';

const BASE_CONFIG: GradingConfig = {
  hariEfektif: 105,
  potonganSakit: 1,
  potonganIjin: 2,
  potonganAlfa: 5,
  bobotKehadiran: 10,
  bobotKeaktifan: 10,
  bobotSikap: 10,
  bobotFormatif: 30,
  bobotSumatif: 20,
  bobotSas: 20,
  kkm: 72,
};

const SAMPLE_SUBJECT: SubjectInfo = {
  id: 'sub-mtk',
  code: 'MTK',
  name: 'Matematika',
  shortName: 'Matematika',
  kkm: 78,
  tpCount: 3,
  slmCount: 2,
  tpLabels: ['Bilangan Cacah Sampai 10.000', 'Operasi Perkalian', ''],
  tpKktpCounts: [2, 1, 1],
  tpKktpLabels: {
    tp1: ['Membaca lambang bilangan', 'Mengurutkan bilangan'],
  },
};

test('attendance and weight tooltips reflect live grading config values', () => {
  const sakit = getStaticColumnTooltip('sakit', BASE_CONFIG, SAMPLE_SUBJECT);
  assert.equal(sakit.title, 'Sakit (S)');
  assert.match(sakit.meta || '', /0–105 hari/);
  assert.match(sakit.meta || '', /−1 poin\/hari/);

  const alfa = getStaticColumnTooltip('alfa', BASE_CONFIG, SAMPLE_SUBJECT);
  assert.match(alfa.meta || '', /−5 poin\/hari/);

  const nilaiHadir = getStaticColumnTooltip('nilai-hadir', BASE_CONFIG, SAMPLE_SUBJECT);
  assert.match(nilaiHadir.meta || '', /Bobot 10%/);

  const akhir = getStaticColumnTooltip('akhir', BASE_CONFIG, SAMPLE_SUBJECT);
  assert.match(akhir.meta || '', /KKM 78/);
});

test('TP and KKTP tooltips resolve custom labels and fallback descriptions', () => {
  const tp1 = getTpHeaderTooltip(SAMPLE_SUBJECT, 0, 2, BASE_CONFIG);
  assert.equal(tp1.title, 'Tujuan Pembelajaran 1 (TP 1)');
  assert.equal(tp1.description, 'Bilangan Cacah Sampai 10.000');
  assert.match(tp1.meta || '', /2 KKTP/);

  const tp3 = getTpHeaderTooltip(SAMPLE_SUBJECT, 2, 1, BASE_CONFIG);
  assert.match(tp3.description, /Tujuan Pembelajaran ke-3/);

  const k1 = getKktpCellHeaderTooltip(SAMPLE_SUBJECT, 0, 0, 2);
  assert.equal(k1.title, 'TP 1 · KKTP 1 (K1)');
  assert.equal(k1.description, 'Membaca lambang bilangan');
  assert.match(k1.meta || '', /Masuk rata-rata TP1/);

  const kSingle = getKktpCellHeaderTooltip(SAMPLE_SUBJECT, 1, 0, 1);
  assert.match(kSingle.description, /Operasi Perkalian/);
  assert.match(kSingle.meta || '', /Menjadi nilai TP 2/);
});

test('TP average and SLM tooltips provide accurate calculation guidance', () => {
  const tpAvg = getTpAverageHeaderTooltip(0, 2);
  assert.equal(tpAvg.title, 'Rata-rata TP 1');
  assert.match(tpAvg.description, /2 nilai KKTP/);

  const slm1 = getSlmHeaderTooltip(0, BASE_CONFIG);
  assert.equal(slm1.title, 'Sumatif Lingkup Materi 1 (SLM 1)');
  assert.match(slm1.meta || '', /Bobot Sumatif 20%/);
});
