import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { HorseLoadingIndicator } from '../../common/HorseLoadingIndicator';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  loading = false,
  fullWidth = false,
  className = '',
  children,
  disabled,
  ...props
}) => (
  <button
    {...props}
    disabled={disabled || loading}
    className={`admin-button admin-button--${variant}${fullWidth ? ' admin-button--full' : ''} ${className}`.trim()}
  >
    {loading && <HorseLoadingIndicator className="admin-button__horse" />}
    {children}
  </button>
);

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: React.ReactNode;
}

export const IconButton: React.FC<IconButtonProps> = ({ label, icon, className = '', ...props }) => (
  <button
    {...props}
    type={props.type || 'button'}
    aria-label={label}
    title={label}
    className={`admin-icon-button ${className}`.trim()}
  >
    {icon}
  </button>
);

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & FieldProps;

export const Input: React.FC<InputProps> = ({ id, label, hint, error, className = '', ...props }) => (
  <label className="admin-field" htmlFor={id}>
    <span className="admin-field__label">{label}</span>
    <input
      {...props}
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      className={`admin-input ${className}`.trim()}
    />
    {error && <span id={`${id}-error`} className="admin-field__error">{error}</span>}
    {!error && hint && <span id={`${id}-hint`} className="admin-field__hint">{hint}</span>}
  </label>
);

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & FieldProps;

export const Select: React.FC<SelectProps> = ({
  id,
  label,
  hint,
  error,
  className = '',
  children,
  ...props
}) => (
  <label className="admin-field" htmlFor={id}>
    <span className="admin-field__label">{label}</span>
    <select
      {...props}
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      className={`admin-select ${className}`.trim()}
    >
      {children}
    </select>
    {error && <span id={`${id}-error`} className="admin-field__error">{error}</span>}
    {!error && hint && <span id={`${id}-hint`} className="admin-field__hint">{hint}</span>}
  </label>
);

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps;

export const Textarea: React.FC<TextareaProps> = ({
  id,
  label,
  hint,
  error,
  className = '',
  ...props
}) => (
  <label className="admin-field" htmlFor={id}>
    <span className="admin-field__label">{label}</span>
    <textarea
      {...props}
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      className={`admin-textarea ${className}`.trim()}
    />
    {error && <span id={`${id}-error`} className="admin-field__error">{error}</span>}
    {!error && hint && <span id={`${id}-hint`} className="admin-field__hint">{hint}</span>}
  </label>
);

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="admin-switch"
  >
    <span className="admin-switch__track" aria-hidden="true">
      <span className="admin-switch__thumb" />
    </span>
    <span>
      <span>{label}</span>
      {description && <span className="admin-field__hint" style={{ display: 'block' }}>{description}</span>}
    </span>
  </button>
);

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export const Badge: React.FC<{ children: React.ReactNode; tone?: BadgeTone }> = ({
  children,
  tone = 'neutral',
}) => <span className={`admin-badge admin-badge--${tone}`}>{children}</span>;

const STATUS_TONES: Record<string, BadgeTone> = {
  confirmed: 'success',
  completed: 'info',
  cancelled: 'danger',
  released: 'warning',
  live: 'success',
  available: 'success',
  hidden: 'neutral',
  'coming soon': 'warning',
  booked: 'info',
  disabled: 'danger',
};

export const StatusChip: React.FC<{ status: string }> = ({ status }) => (
  <Badge tone={STATUS_TONES[status.toLowerCase()] || 'neutral'}>{status}</Badge>
);

export const Card: React.FC<React.HTMLAttributes<HTMLElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <section {...props} className={`admin-card ${className}`.trim()}>
    {children}
  </section>
);

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, actions }) => (
  <div className="admin-page-header">
    <div className="min-w-0">
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </div>
    {actions && <div className="shrink-0">{actions}</div>}
  </div>
);

export interface DataTableColumn<T> {
  key: string;
  label: string;
  render: (row: T, index: number) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => React.Key;
  emptyTitle?: string;
  emptyMessage?: string;
  initialRows?: number;
  onRowClick?: (row: T) => void;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  emptyTitle = 'No results',
  emptyMessage = 'There is nothing to show here yet.',
  initialRows = 10,
  onRowClick,
}: DataTableProps<T>) {
  const [visibleCount, setVisibleCount] = useState(initialRows);

  useEffect(() => setVisibleCount(initialRows), [rows, initialRows]);

  if (!rows.length) {
    return <EmptyState title={emptyTitle} message={emptyMessage} />;
  }

  return (
    <div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>{columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.slice(0, visibleCount).map((row, index) => (
              <tr
                key={rowKey(row, index)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onRowClick(row);
                  }
                } : undefined}
                tabIndex={onRowClick ? 0 : undefined}
              >
                {columns.map((column) => <td key={column.key}>{column.render(row, index)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > visibleCount && (
        <div className="mt-4 text-center">
          <Button variant="secondary" onClick={() => setVisibleCount((count) => count + initialRows)}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}

export const StatCard: React.FC<{
  label: string;
  value: React.ReactNode;
  detail?: string;
  icon?: React.ReactNode;
}> = ({ label, value, detail, icon }) => (
  <Card className="admin-stat-card">
    <div className="flex items-center justify-between gap-3">
      <span className="admin-stat-card__label">{label}</span>
      {icon && <span aria-hidden="true" className="text-[var(--admin-primary)]">{icon}</span>}
    </div>
    <strong className="admin-stat-card__value">{value}</strong>
    {detail && <span className="admin-field__hint">{detail}</span>}
  </Card>
);

function useDialogFocus(open: boolean, onClose: () => void, ref: React.RefObject<HTMLDivElement | null>) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = ref.current;
    const focusableSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = dialog ? Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)) : [];
    (focusables[0] || dialog)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const currentFocusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector));
      if (!currentFocusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = currentFocusable[0];
      const last = currentFocusable[currentFocusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [open, ref]);
}

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({ open, title, onClose, children, footer }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, onClose, dialogRef);
  if (!open) return null;

  return createPortal(
    <div className="admin-dialog-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="admin-dialog">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="m-0 text-lg font-semibold">{title}</h2>
          <IconButton label="Close dialog" icon={<X size={18} />} onClick={onClose} />
        </div>
        {children}
        {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
      </section>
    </div>,
    document.body
  );
};

export const SideDrawer: React.FC<ModalProps> = ({ open, title, onClose, children, footer }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, onClose, dialogRef);
  if (!open) return null;

  return createPortal(
    <div className="admin-dialog-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="admin-dialog admin-dialog--drawer">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="m-0 text-lg font-semibold">{title}</h2>
          <IconButton label="Close details" icon={<X size={18} />} onClick={onClose} />
        </div>
        {children}
        {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
      </section>
    </div>,
    document.body
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, message, confirmLabel = 'Confirm', onConfirm, onCancel }) => (
  <Modal
    open={open}
    title={title}
    onClose={onCancel}
    footer={
      <>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm}>{confirmLabel}</Button>
      </>
    }
  >
    <p className="m-0 text-sm text-[var(--admin-muted)]">{message}</p>
  </Modal>
);

export const Toast: React.FC<{
  message: string;
  tone?: 'success' | 'error' | 'info';
  onDismiss?: () => void;
}> = ({ message, tone = 'info', onDismiss }) => (
  <div className={`admin-toast admin-toast--${tone} flex items-center justify-between gap-4`} role={tone === 'error' ? 'alert' : 'status'}>
    <span>{message}</span>
    {onDismiss && <IconButton label="Dismiss notification" icon={<X size={16} />} onClick={onDismiss} />}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  message?: string;
  action?: React.ReactNode;
}> = ({ title, message, action }) => (
  <div className="admin-card admin-empty-state">
    <strong>{title}</strong>
    {message && <span>{message}</span>}
    {action}
  </div>
);

export const Skeleton: React.FC<{ lines?: number; height?: number }> = ({
  lines = 3,
  height = 16,
}) => (
  <div className="grid gap-3" aria-label="Loading" role="status">
    {Array.from({ length: lines }, (_, index) => (
      <span
        key={index}
        className="admin-skeleton"
        style={{ height, width: index === lines - 1 ? '68%' : '100%' }}
      />
    ))}
    <span className="sr-only">Loading</span>
  </div>
);
