"use client";

import { confirmDialog } from "@/lib/confirm-dialog";
import { useFormStatus } from "react-dom";
import { useState, type ReactNode } from "react";
import { IconCheck, IconClose, IconEye, IconEyeOff } from "@/components/icons";
import { CharCount } from "@/components/char-count";
import { LIMITS } from "@/lib/text-limits";

export function SubmitButton({
  children,
  className = "btn btn-primary w-full",
  pendingLabel = "Working…",
}: {
  children: ReactNode;
  className?: string;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? (
        <>
          <Spinner /> {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="animate-spin" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Alert({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) {
  const styles = {
    error: "bg-[var(--color-critical-soft)] text-[var(--color-critical-ink)]",
    success: "bg-[var(--color-positive-soft)] text-[var(--color-positive-ink)]",
    info: "bg-[var(--color-brand-soft)] text-[var(--color-brand-deep)]",
  }[tone];
  return (
    <div className={`flex items-start gap-2.5 rounded-[var(--radius-sm)] px-3.5 py-3 text-sm ${styles}`} role={tone === "error" ? "alert" : "status"}>
      <span className="mt-0.5 shrink-0">
        {tone === "error" ? <IconClose size={15} /> : <IconCheck size={15} />}
      </span>
      <span className="leading-relaxed">{children}</span>
    </div>
  );
}

export function Field({
  label,
  name,
  type = "text",
  placeholder,
  required,
  defaultValue,
  hint,
  autoComplete,
  min,
  max,
  step,
  maxLength = type === "text" ? LIMITS.line : undefined,
  minLength,
  pattern,
  inputMode,
  suggestions,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  defaultValue?: string | number;
  hint?: string;
  autoComplete?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  inputMode?: "text" | "email" | "tel" | "numeric" | "decimal" | "url" | "search";
  /** Offered while typing; anything else can still be typed. */
  suggestions?: readonly string[];
}) {
  // Password fields get a show/hide toggle so people can check what they typed.
  const isPassword = type === "password";
  const [reveal, setReveal] = useState(false);
  const [length, setLength] = useState(String(defaultValue ?? "").length);
  const counted = type === "text" && maxLength ? maxLength : null;
  const input = (
      <input
        id={name}
        name={name}
        type={isPassword && reveal ? "text" : type}
        className={isPassword ? "field !pr-12" : "field"}
        placeholder={placeholder}
        required={required}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        min={min}
        max={max}
        step={step}
        maxLength={maxLength}
        minLength={minLength}
        pattern={pattern}
        title={pattern ? hint : undefined}
        inputMode={inputMode}
        onChange={counted ? (e) => setLength(e.target.value.length) : undefined}
        aria-describedby={hint ? `${name}-hint` : undefined}
        list={suggestions ? `${name}-suggestions` : undefined}
        {...(isPassword ? { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } : {})}
      />
  );
  return (
    <div className="min-w-0">
      <label className="field-label" htmlFor={name}>
        {label}
        {required ? <span className="ml-0.5 text-[var(--color-critical-ink)]">*</span> : null}
      </label>
      {isPassword ? (
        <div className="relative">
          {input}
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            aria-pressed={reveal}
            aria-controls={name}
            title={reveal ? "Hide password" : "Show password"}
            className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-[var(--color-muted)] transition hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink)]"
          >
            {reveal ? <IconEyeOff size={18} /> : <IconEye size={18} />}
          </button>
        </div>
      ) : (
        input
      )}
      {suggestions ? (
        <datalist id={`${name}-suggestions`}>
          {suggestions.map((x) => <option key={x} value={x} />)}
        </datalist>
      ) : null}
      {counted ? <CharCount quiet length={length} max={counted} /> : null}
      {hint ? <p id={`${name}-hint`} className="mt-1.5 text-xs text-[var(--color-subtle)]">{hint}</p> : null}
    </div>
  );
}

export function TextArea({
  label,
  name,
  placeholder,
  required,
  defaultValue,
  hint,
  rows = 4,
  maxLength = LIMITS.description,
}: {
  label: string;
  name: string;
  placeholder?: string;
  required?: boolean;
  defaultValue?: string;
  hint?: string;
  rows?: number;
  maxLength?: number;
}) {
  const [length, setLength] = useState((defaultValue ?? "").replace(/\r\n?/g, "\n").length);
  return (
    <div className="min-w-0">
      <label className="field-label" htmlFor={name}>
        {label}
        {required ? <span className="ml-0.5 text-[var(--color-critical-ink)]">*</span> : null}
      </label>
      <textarea
        id={name}
        name={name}
        rows={rows}
        className="field"
        placeholder={placeholder}
        required={required}
        defaultValue={defaultValue}
        maxLength={maxLength}
        onChange={(e) => setLength(e.target.value.length)}
        aria-describedby={`${name}-count${hint ? ` ${name}-hint` : ""}`}
      />
      <CharCount id={`${name}-count`} length={length} max={maxLength} />
      {hint ? <p id={`${name}-hint`} className="mt-1.5 text-xs text-[var(--color-subtle)]">{hint}</p> : null}
    </div>
  );
}

export function Select({
  label,
  name,
  id = name,
  options = [],
  groups = [],
  required,
  defaultValue,
  hint,
  placeholder,
}: {
  label: string;
  name: string;
  /** Defaults to name; set it when the same name appears twice on a page. */
  id?: string;
  options?: Array<{ value: string; label: string }>;
  /** Options under headings, shown after any plain ones. */
  groups?: Array<{ label: string; options: Array<{ value: string; label: string }> }>;
  required?: boolean;
  defaultValue?: string;
  hint?: string;
  placeholder?: string;
}) {
  return (
    <div className="min-w-0">
      <label className="field-label" htmlFor={id}>
        {label}
        {required ? <span className="ml-0.5 text-[var(--color-critical-ink)]">*</span> : null}
      </label>
      <select id={id} name={name} className="field" required={required} defaultValue={defaultValue ?? ""}>
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
      {hint ? <p className="mt-1.5 text-xs text-[var(--color-subtle)]">{hint}</p> : null}
    </div>
  );
}

export function Toggle({
  label,
  name,
  defaultChecked,
  hint,
}: {
  label: string;
  name: string;
  defaultChecked?: boolean;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--color-line)] p-3.5 transition hover:border-[var(--color-line-strong)]">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-brand)]"
      />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-[var(--color-ink)]">{label}</span>
        {hint ? <span className="mt-0.5 block text-xs text-[var(--color-muted)]">{hint}</span> : null}
      </span>
    </label>
  );
}

/**
 * A one-button form that asks for confirmation before submitting to a server
 * action. Used for destructive admin actions (suspend, remove).
 */
export function ConfirmSubmit({
  action,
  fields,
  label,
  confirm,
  tone = "quiet",
}: {
  action: (formData: FormData) => void | Promise<void>;
  fields: Record<string, string>;
  label: string;
  confirm: string;
  tone?: "quiet" | "critical";
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        // Ask in-app first; once confirmed, submit for real (flagged so this doesn't ask again).
        const form = e.currentTarget;
        if (form.dataset.confirmed === "1") {
          delete form.dataset.confirmed;
          return;
        }
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
        void confirmDialog(confirm).then((ok) => {
          if (!ok) return;
          form.dataset.confirmed = "1";
          form.requestSubmit(submitter as HTMLButtonElement | null ?? undefined);
        });
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton
        pendingLabel="…"
        className={`btn btn-quiet btn-sm whitespace-nowrap ${
          tone === "critical" ? "text-[var(--color-critical-ink)] hover:bg-[var(--color-critical-soft)]" : ""
        }`}
      >
        {label}
      </SubmitButton>
    </form>
  );
}

/** A form that asks in-app before it submits (any fields, any buttons). */
export function ConfirmForm({
  action,
  confirm,
  className,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  confirm: string | { title: string; message?: string; confirmLabel?: string; tone?: "danger" | "default" };
  className?: string;
  children: ReactNode;
}) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={(e) => {
        const form = e.currentTarget;
        if (form.dataset.confirmed === "1") {
          delete form.dataset.confirmed;
          return;
        }
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        void confirmDialog(confirm).then((ok) => {
          if (!ok) return;
          form.dataset.confirmed = "1";
          form.requestSubmit(submitter ?? undefined);
        });
      }}
    >
      {children}
    </form>
  );
}
