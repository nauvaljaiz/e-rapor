import React from 'react';

interface DapodikFormFieldProps {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}

export const DAPODIK_INPUT_CLS =
  'w-full h-9 sm:h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed';

export const DAPODIK_TEXTAREA_CLS =
  'w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed';

export const DAPODIK_SELECT_CLS =
  'w-full h-9 sm:h-10 pl-3 pr-8 text-xs sm:text-sm font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 hover:border-slate-300 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed cursor-pointer';

export const DapodikFormField: React.FC<DapodikFormFieldProps> = ({
  label,
  required,
  hint,
  error,
  children,
}) => (
  <label className="block space-y-1.5 min-w-0">
    <span className="block text-xs font-medium text-slate-700">
      {label}
      {required && (
        <span className="text-rose-600 ml-0.5" aria-hidden="true">
          *
        </span>
      )}
    </span>
    {children}
    {error ? (
      <span className="block text-[11px] font-medium text-rose-600">{error}</span>
    ) : hint ? (
      <span className="block text-[11px] text-slate-500 leading-snug">{hint}</span>
    ) : null}
  </label>
);

export const FormField = DapodikFormField;
export const INPUT_CLS = DAPODIK_INPUT_CLS;
export const TEXTAREA_CLS = DAPODIK_TEXTAREA_CLS;
export const SELECT_CLS = DAPODIK_SELECT_CLS;
