import assert from 'node:assert/strict';
import test from 'node:test';
import { capitalizeSubjectName } from './subjectName';

test('capitalizes the first letter of each subject-name word', () => {
  assert.equal(capitalizeSubjectName('bahasa indonesia'), 'Bahasa Indonesia');
  assert.equal(capitalizeSubjectName('seni-rupa'), 'Seni-Rupa');
  assert.equal(capitalizeSubjectName(''), '');
});
