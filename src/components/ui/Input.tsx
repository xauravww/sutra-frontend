"use client";

import type { InputHTMLAttributes, ReactNode } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  trailing?: ReactNode;
  error?: string;
};

export default function Input({ label, trailing, error, id, className = "", ...props }: InputProps) {
  const inputId = id ?? props.name ?? label.toLowerCase().replace(/\s+/g, "-");

  return (
    <div>
      <label htmlFor={inputId} className="block text-[13px] font-semibold text-sutra-ink-2 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? "true" : undefined}
          className={`w-full h-11 rounded-lg border bg-white px-3.5 text-[15px] text-sutra-ink transition-colors outline-none focus-visible:outline-none placeholder:text-sutra-ink-3 ${
            error
              ? "border-red-500 focus:border-red-600"
              : "border-sutra-line focus:border-navy"
          } ${
            trailing ? "pr-12" : ""
          } ${className}`}
          {...props}
          autoComplete={props.autoComplete ?? "off"}
        />
        {trailing && (
          <span className="absolute right-1 top-1/2 -translate-y-1/2">{trailing}</span>
        )}
      </div>
      {error && <p className="mt-1 text-[12px] font-medium text-red-600">{error}</p>}
    </div>
  );
}
