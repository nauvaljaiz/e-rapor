import React from 'react';

interface DapodikFormFieldProps {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}

export const DAPODIK_INPUT_CLS =
  'w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600/25 focus:border-sky-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed';

export const DapodikFormField: React.FC<DapodikFormFieldProps> = ({
  label,
  required,
  hint,
  children,
}) => (
  <label className="block space-y-1">
    <span className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
      {label}
      {required && <span className="text-rose-500">*</span>}
    </span>
    {children}
    {hint && <span className="block text-[10.5px] text-slate-400">{hint}</span>}
  </label>
);
