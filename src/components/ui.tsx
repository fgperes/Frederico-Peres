import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  action,
  icon: Icon,
  avatar,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: LucideIcon;
  avatar?: ReactNode;
}) {
  // O design não mostra um ícone grande junto ao título em nenhum ecrã —
  // só texto, mais denso. O avatar (usado no Dashboard) mantém-se, por
  // mostrar a foto real da pessoa, não um ícone decorativo do módulo.
  void Icon;
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        {avatar && <span className="mt-0.5 shrink-0">{avatar}</span>}
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            {title}
          </h1>
          {description && (
            <p className="mt-0.5 text-sm text-stone-500 dark:text-stone-400">{description}</p>
          )}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-stone-200 bg-white p-6 shadow-[0_1px_3px_rgba(28,25,23,0.06)] dark:border-stone-800 dark:bg-stone-900 dark:shadow-none ${className}`}
    >
      {children}
    </div>
  );
}

const STAT_ACCENTS = {
  violet: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400",
  emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400",
  amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
  rose: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400",
  sky: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-400",
} as const;

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = "violet",
  href,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  accent?: keyof typeof STAT_ACCENTS;
  href?: string;
}) {
  const body = (
    <div className="flex items-start justify-between">
      <div>
        <p className="text-sm font-medium text-stone-500 dark:text-stone-400">{label}</p>
        <p className="mt-1.5 text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
          {value}
        </p>
        {hint && <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{hint}</p>}
      </div>
      {Icon && (
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${STAT_ACCENTS[accent]}`}
        >
          <Icon size={18} strokeWidth={2} />
        </span>
      )}
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_1px_3px_rgba(28,25,23,0.06)] transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md dark:border-stone-800 dark:bg-stone-900 dark:shadow-none dark:hover:border-violet-700"
      >
        {body}
      </Link>
    );
  }

  return <Card className="p-5">{body}</Card>;
}

const BADGE_COLORS = {
  slate: "bg-stone-100 text-stone-600 ring-1 ring-inset ring-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:ring-stone-700",
  green: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20",
  red: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/20",
  amber: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20",
  blue: "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-400 dark:ring-violet-500/20",
} as const;

export function Badge({
  children,
  color = "slate",
}: {
  children: ReactNode;
  color?: keyof typeof BADGE_COLORS;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE_COLORS[color]}`}
    >
      {children}
    </span>
  );
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-stone-900";

export function LinkButton({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const styles =
    variant === "primary"
      ? "bg-violet-600 text-white hover:bg-violet-700 shadow-sm shadow-violet-600/20"
      : "border border-stone-300 text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800";
  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${FOCUS_RING} ${styles} ${className}`}
    >
      {children}
    </Link>
  );
}

export function Button({
  children,
  variant = "primary",
  type = "button",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "danger-outline";
}) {
  const styles =
    variant === "primary"
      ? "bg-violet-600 text-white hover:bg-violet-700 shadow-sm shadow-violet-600/20"
      : variant === "danger"
        ? "bg-rose-600 text-white hover:bg-rose-700 shadow-sm shadow-rose-600/20"
        : variant === "danger-outline"
          ? "border border-rose-300 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
          : "border border-stone-300 text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800";
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${FOCUS_RING} ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Primitivos de formulário — estilo consistente (foco, erro, hint) para usar
// em vez de <input>/<select>/<textarea> "em bruto". O estado de foco já é
// garantido globalmente em globals.css para qualquer campo nativo, mas estes
// componentes acrescentam o wrapper de label/hint/erro e o tamanho/raio
// consistentes com o resto do sistema de design.
// ---------------------------------------------------------------------------

const FIELD_BASE =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-400 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:placeholder:text-stone-500 dark:disabled:bg-stone-900";

export function Label({
  children,
  htmlFor,
  className = "",
}: {
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <label htmlFor={htmlFor} className={`mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400 ${className}`}>
      {children}
    </label>
  );
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  className = "",
  children,
}: {
  label?: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      {label && <Label htmlFor={htmlFor}>{label}</Label>}
      {children}
      {error ? (
        <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : (
        hint && <p className="mt-1 text-xs text-stone-400 dark:text-stone-500">{hint}</p>
      )}
    </div>
  );
}

export function Input({
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${FIELD_BASE} ${className}`} {...props} />;
}

export function Select({
  className = "",
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${FIELD_BASE} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({
  className = "",
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${FIELD_BASE} ${className}`} {...props} />;
}

// Envolve tabelas largas com scroll horizontal discreto — evita que a
// tabela force a página inteira a abrir em ecrãs pequenos.
export function TableScroll({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`scroll-thin overflow-x-auto ${className}`}>{children}</div>;
}

export function EmptyState({
  message,
  icon: Icon,
}: {
  message: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50/50 p-10 text-center dark:border-stone-700 dark:bg-stone-900/50">
      {Icon && (
        <span className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400">
          <Icon size={18} strokeWidth={1.75} />
        </span>
      )}
      <p className="text-sm text-stone-500 dark:text-stone-400">{message}</p>
    </div>
  );
}
