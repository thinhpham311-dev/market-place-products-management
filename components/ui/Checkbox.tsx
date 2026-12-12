'use client';

import React, { useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import { Icons } from './Icons';

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> {
  /** Visual size of the checkbox box */
  size?: 'sm' | 'md' | 'lg';
  /** Color theme variant when checked or indeterminate */
  variant?: 'primary' | 'success' | 'danger';
  /** Displays a horizontal dash icon and sets native indeterminate state */
  indeterminate?: boolean;
  /** Optional inline label rendered beside the checkbox */
  label?: React.ReactNode;
  /** Optional secondary helper text rendered below the label */
  description?: React.ReactNode;
  /** Optional error message shown below the checkbox */
  error?: string;
  /** Vertical alignment between the checkbox box and multi-line label */
  align?: 'center' | 'start';
  /** Extra classes applied to the outer wrapper */
  wrapperClassName?: string;
  /** Extra classes applied to the label text container */
  labelClassName?: string;
  /** Extra classes applied to the visual checkbox square */
  boxClassName?: string;
  /** React 19 ref prop */
  ref?: React.Ref<HTMLInputElement>;
}

const SIZE_STYLES = {
  sm: {
    box: 'w-4 h-4 rounded-[5px]',
    icon: 11,
  },
  md: {
    box: 'w-[18px] h-[18px] rounded-[6px]',
    icon: 12,
  },
  lg: {
    box: 'w-5 h-5 rounded-[7px]',
    icon: 14,
  },
} as const;

const VARIANT_STYLES = {
  primary: {
    active:
      'bg-indigo-600 border-indigo-600 text-white shadow-xs shadow-indigo-500/25 dark:bg-indigo-500 dark:border-indigo-500 group-hover/checkbox:bg-indigo-700 group-hover/checkbox:border-indigo-700 dark:group-hover/checkbox:bg-indigo-400 dark:group-hover/checkbox:border-indigo-400',
    idle:
      'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 group-hover/checkbox:border-indigo-500 dark:group-hover/checkbox:border-indigo-400',
    ring: 'peer-focus-visible:ring-indigo-500/35',
  },
  success: {
    active:
      'bg-emerald-600 border-emerald-600 text-white shadow-xs shadow-emerald-500/25 dark:bg-emerald-500 dark:border-emerald-500 group-hover/checkbox:bg-emerald-700 group-hover/checkbox:border-emerald-700 dark:group-hover/checkbox:bg-emerald-400 dark:group-hover/checkbox:border-emerald-400',
    idle:
      'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 group-hover/checkbox:border-emerald-500 dark:group-hover/checkbox:border-emerald-400',
    ring: 'peer-focus-visible:ring-emerald-500/35',
  },
  danger: {
    active:
      'bg-rose-600 border-rose-600 text-white shadow-xs shadow-rose-500/25 dark:bg-rose-500 dark:border-rose-500 group-hover/checkbox:bg-rose-700 group-hover/checkbox:border-rose-700 dark:group-hover/checkbox:bg-rose-400 dark:group-hover/checkbox:border-rose-400',
    idle:
      'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 group-hover/checkbox:border-rose-500 dark:group-hover/checkbox:border-rose-400',
    ring: 'peer-focus-visible:ring-rose-500/35',
  },
} as const;

export const Checkbox: React.FC<CheckboxProps> = ({
  size = 'md',
  variant = 'primary',
  indeterminate = false,
  label,
  description,
  error,
  align = 'center',
  wrapperClassName = '',
  labelClassName = '',
  boxClassName = '',
  className = '',
  checked,
  defaultChecked,
  disabled = false,
  id,
  onChange,
  ref,
  ...props
}) => {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const innerRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => innerRef.current as HTMLInputElement);

  const isControlled = checked !== undefined;
  const [internalChecked, setInternalChecked] = useState<boolean>(Boolean(defaultChecked));
  const isChecked = isControlled ? Boolean(checked) : internalChecked;
  const isActive = isChecked || indeterminate;

  useEffect(() => {
    if (innerRef.current) {
      innerRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isControlled) {
      setInternalChecked(e.target.checked);
    }
    onChange?.(e);
  };

  const sizeConfig = SIZE_STYLES[size];
  const variantConfig = VARIANT_STYLES[variant];
  const alignClass = align === 'start' ? 'items-start' : 'items-center';

  return (
    <div className={`inline-flex flex-col ${wrapperClassName}`}>
      <label
        htmlFor={inputId}
        className={`group/checkbox relative inline-flex ${alignClass} gap-2.5 select-none ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        } ${className}`}
      >
        <input
          ref={innerRef}
          id={inputId}
          type="checkbox"
          checked={isControlled ? isChecked : undefined}
          defaultChecked={!isControlled ? defaultChecked : undefined}
          disabled={disabled}
          aria-checked={indeterminate ? 'mixed' : isChecked}
          onChange={handleChange}
          className="peer sr-only"
          {...props}
        />

        <span
          aria-hidden="true"
          className={`relative shrink-0 inline-flex items-center justify-center border-[1.5px] transition-all duration-150 ease-out peer-focus-visible:ring-3 peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-white dark:peer-focus-visible:ring-offset-slate-900 ${
            disabled ? '' : 'group-active/checkbox:scale-95'
          } ${sizeConfig.box} ${variantConfig.ring} ${
            isActive
              ? variantConfig.active
              : error
                ? 'bg-white dark:bg-slate-900 border-rose-500 dark:border-rose-500'
                : variantConfig.idle
          } ${boxClassName}`}
        >
          {indeterminate ? (
            <Icons.Minus size={sizeConfig.icon} strokeWidth={3} className="transition-transform duration-150 scale-100" />
          ) : isChecked ? (
            <Icons.Check size={sizeConfig.icon} strokeWidth={3} className="transition-transform duration-150 scale-100" />
          ) : null}
        </span>

        {(label || description) && (
          <span className={`flex flex-col min-w-0 ${labelClassName}`}>
            {label && (
              <span className="text-xs sm:text-[13px] font-medium text-slate-700 dark:text-slate-200 leading-snug">
                {label}
              </span>
            )}
            {description && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                {description}
              </span>
            )}
          </span>
        )}
      </label>

      {error && (
        <span className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
          {error}
        </span>
      )}
    </div>
  );
};
