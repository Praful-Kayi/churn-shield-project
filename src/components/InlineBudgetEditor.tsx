import React, { useEffect, useRef, useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import {
  BUDGET_MAX_INR,
  BUDGET_MIN_INR,
  formatINRCompact,
  parseBudgetINR,
} from '../utils/currency';

interface InlineBudgetEditorProps {
  value: number;
  onChange: (nextBudgetINR: number) => void;
  prefix?: string;
  id?: string;
  ariaLabel?: string;
  accent?: boolean;
  hidePrefixOnMobile?: boolean;
}

export const InlineBudgetEditor: React.FC<InlineBudgetEditorProps> = ({
  value,
  onChange,
  prefix,
  id,
  ariaLabel = 'Edit campaign budget in INR',
  accent = false,
  hidePrefixOnMobile = false,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const startEditing = () => {
    cancelledRef.current = false;
    setInvalid(false);
    setDraft(String(value));
    setEditing(true);
  };

  const commit = () => {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      setEditing(false);
      setInvalid(false);
      return;
    }
    const parsed = parseBudgetINR(draft, BUDGET_MIN_INR, BUDGET_MAX_INR);
    if (parsed === null) {
      setDraft(String(value));
      setInvalid(false);
      setEditing(false);
      return;
    }
    if (parsed !== value) {
      onChange(parsed);
    }
    setInvalid(false);
    setEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelledRef.current = true;
      setDraft(String(value));
      setInvalid(false);
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        {prefix && (
          <span
            className={`text-xs text-[#64748B] ${hidePrefixOnMobile ? 'hidden sm:inline' : ''}`}
          >
            {prefix}
          </span>
        )}
        <span
          className={`inline-flex items-center rounded-md border bg-white px-2 py-0.5 shadow-xs ${
            invalid
              ? 'border-[#B91C1C] ring-1 ring-[#B91C1C]/30'
              : 'border-[#0F5C5C] ring-1 ring-[#0F5C5C]/25'
          }`}
        >
          <span className="text-xs font-mono text-[#64748B] mr-0.5">₹</span>
          <input
            ref={inputRef}
            id={id}
            type="text"
            inputMode="decimal"
            aria-label={ariaLabel}
            value={draft}
            onChange={(e) => {
              const next = e.target.value;
              setDraft(next);
              setInvalid(next.trim().length > 0 && parseBudgetINR(next) === null);
            }}
            onBlur={commit}
            onKeyDown={handleKeyDown}
            placeholder="250000 or 2.5L"
            className="w-24 bg-transparent font-mono text-xs font-medium tabular-nums text-[#0F172A] outline-none"
          />
          <button
            type="button"
            aria-label="Apply budget"
            onMouseDown={(e) => {
              // Prevent blur from firing before click
              e.preventDefault();
            }}
            onClick={commit}
            className="ml-1 rounded p-0.5 text-[#0F5C5C] hover:bg-[#E6F2F2]"
          >
            <Check className="h-3 w-3" />
          </button>
        </span>
      </span>
    );
  }

  return (
    <button
      id={id}
      type="button"
      onClick={startEditing}
      aria-label={`${ariaLabel}. Current budget ${formatINRCompact(value)}`}
      title="Click to edit budget (e.g. 350000, 3.5L, 80k)"
      className="group inline-flex items-center gap-1.5 rounded-md border border-transparent hover:border-[#CBD5E1] hover:bg-[#F7F8FA] px-2 py-1 text-xs transition-colors whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-[#0F5C5C]/30 focus:border-[#0F5C5C]"
    >
      {prefix && (
        <span className={`text-[#64748B] ${hidePrefixOnMobile ? 'hidden sm:inline' : ''}`}>
          {prefix}
        </span>
      )}
      <span
        className={`font-mono font-semibold tabular-nums ${
          accent ? 'text-[#0F5C5C]' : 'text-[#0F172A]'
        }`}
      >
        {formatINRCompact(value)}
      </span>
      <Pencil
        className={`h-3 w-3 shrink-0 transition-colors ${
          accent
            ? 'text-[#0F5C5C]/70 group-hover:text-[#0F5C5C]'
            : 'text-[#94A3B8] group-hover:text-[#0F5C5C]'
        }`}
      />
    </button>
  );
};
