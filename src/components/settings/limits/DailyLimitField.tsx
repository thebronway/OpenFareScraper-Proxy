'use client';

import { useEffect, useState } from 'react';

interface Props {
  id: string;
  label: string;
  unit: string;
  /** The saved limit, or null for none. */
  value: number | null;
  suggested: number;
  max: number;
  saving: boolean;
  onSave: (next: number | null) => Promise<boolean>;
  onInvalid: (message: string) => void;
}

/** One daily limit. Saves on blur or Enter, and an empty field means no limit. */
export default function DailyLimitField({ id, label, unit, value, suggested, max, saving, onSave, onInvalid }: Props) {
  const saved = value === null ? '' : String(value);
  const [text, setText] = useState(saved);

  useEffect(() => setText(saved), [saved]);

  const save = async (next: number | null) => {
    if (next === value) {
      setText(saved);
      return;
    }
    if (!(await onSave(next))) setText(saved);
  };

  const commit = (input: HTMLInputElement) => {
    const trimmed = text.trim();
    const next = trimmed === '' ? null : Number(trimmed);
    // A number field gives '' for text it cannot read, so badInput tells that apart from an empty field
    if (input.validity.badInput || (next !== null && (!Number.isInteger(next) || next < 1 || next > max))) {
      onInvalid(`Enter a whole number from 1 to ${max.toLocaleString('en-US')}, or leave it empty for no limit.`);
      input.value = saved;
      setText(saved);
      return;
    }
    void save(next);
  };

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-300 mb-1.5">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          step={1}
          disabled={saving}
          value={text}
          placeholder="No limit"
          aria-describedby={`${id}-hint`}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-md bg-gunmetal-canvas border border-gunmetal-border text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-slate-500 disabled:opacity-50"
        />
        <span className="text-xs text-gunmetal-muted shrink-0">{unit}</span>
      </div>
      <div id={`${id}-hint`} className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gunmetal-muted">
        <span>
          Suggested: {suggested.toLocaleString('en-US')} {unit}
        </span>
        {value !== suggested && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void save(suggested)}
            className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            Use Suggested
          </button>
        )}
      </div>
    </div>
  );
}
