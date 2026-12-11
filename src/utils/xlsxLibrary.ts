import * as XLSXModule from 'xlsx-js-style';

export const XLSX =
  (XLSXModule as typeof XLSXModule & { default?: typeof XLSXModule }).default ||
  XLSXModule;
