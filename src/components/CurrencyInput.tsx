import React from 'react';

const BRL_NUMBER_FORMATTER = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const MAX_CENTS = 99_999_999_999; // R$ 999.999.999,99

export function formatCurrencyInput(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '';
  return BRL_NUMBER_FORMATTER.format(value);
}

export function parseCurrencyInput(formatted: string): number {
  const digits = formatted.replace(/\D/g, '');
  if (!digits) return Number.NaN;
  const cents = Math.min(MAX_CENTS, Number(digits));
  return Math.round(cents) / 100;
}

export function maskCurrencyDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  const cents = Math.min(MAX_CENTS, Number(digits));
  return BRL_NUMBER_FORMATTER.format(cents / 100);
}

function parsePastedCurrency(text: string): number | null {
  const cleaned = text.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  let normalized = cleaned;
  if (hasComma && hasDot) {
    // Whichever separator appears last is the decimal separator
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = cleaned.split('.');
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = cleaned;
    } else {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.min(MAX_CENTS / 100, Math.round(parsed * 100) / 100);
}

interface CurrencyInputProps {
  value: string;
  onChange: (formattedValue: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}

export function CurrencyInput({
  value,
  onChange,
  placeholder = '0,00',
  required = false,
  disabled = false,
  id,
  ariaLabel,
}: CurrencyInputProps) {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextFormatted = maskCurrencyDigits(e.target.value);
    onChange(nextFormatted);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    const parsed = parsePastedCurrency(pasted);
    if (parsed !== null) {
      e.preventDefault();
      onChange(parsed === 0 ? '0,00' : formatCurrencyInput(parsed));
    }
  };

  return (
    <div className="relative flex items-center">
      <span
        aria-hidden="true"
        className="absolute left-3 text-xs font-mono font-medium text-slate-400 dark:text-slate-500 select-none pointer-events-none"
      >
        R$
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        value={value}
        onChange={handleChange}
        onPaste={handlePaste}
        placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none disabled:bg-slate-50 dark:disabled:bg-slate-800/60"
      />
    </div>
  );
}
