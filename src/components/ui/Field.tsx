import type { InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes } from 'react';
import { cn } from '../../lib/format';

const baseFieldClass =
  'w-full min-h-[46px] rounded-xl border border-[#A7CBD0] bg-white px-3.5 text-[15px] text-[#192D32] placeholder:text-[#647F86] transition-colors focus:border-[#202D48] focus:bg-white focus:outline-none disabled:bg-[#D5EDF0] disabled:opacity-60';

interface FieldWrapperProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}

function FieldWrapper({ label, htmlFor, hint, error, required, children }: FieldWrapperProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-[12px] font-semibold tracking-[0.04em] uppercase text-[#192D32]"
      >
        {label}
        {required && <span className="ml-0.5 text-[#B42318]">*</span>}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[12px] font-medium text-[#B42318]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] text-[#466168]">{hint}</p>
      ) : null}
    </div>
  );
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  id: string;
  hint?: string;
  error?: string;
}

export function TextField({ label, id, hint, error, required, className, ...props }: TextFieldProps) {
  return (
    <FieldWrapper label={label} htmlFor={id} hint={hint} error={error} required={required}>
      <input
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        className={cn(
          baseFieldClass,
          error && 'border-[#B42318] focus:border-[#B42318]',
          className,
        )}
        {...props}
      />
    </FieldWrapper>
  );
}

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  id: string;
  hint?: string;
  error?: string;
}

export function TextAreaField({ label, id, hint, error, required, className, ...props }: TextAreaFieldProps) {
  return (
    <FieldWrapper label={label} htmlFor={id} hint={hint} error={error} required={required}>
      <textarea
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        className={cn(
          baseFieldClass,
          'min-h-[88px] py-3 resize-y',
          error && 'border-[#B42318] focus:border-[#B42318]',
          className,
        )}
        {...props}
      />
    </FieldWrapper>
  );
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  id: string;
  hint?: string;
  error?: string;
}

export function SelectField({ label, id, hint, error, required, className, children, ...props }: SelectFieldProps) {
  return (
    <FieldWrapper label={label} htmlFor={id} hint={hint} error={error} required={required}>
      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        className={cn(
          baseFieldClass,
          error && 'border-[#B42318] focus:border-[#B42318]',
          className,
        )}
        {...props}
      >
        {children}
      </select>
    </FieldWrapper>
  );
}
