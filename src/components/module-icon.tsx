import type { ModuleId } from "@/lib/modules";

export function ModuleIcon({ id, className = "size-6" }: { id: ModuleId; className?: string }) {
  const common = {
    className,
    viewBox: "0 0 32 32",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (id === "vistoria") {
    return (
      <svg {...common}>
        <path d="M6 22 16 8l10 14H6z" />
        <path d="M10 22c1.2-2 2.4-3 6-3s4.8 1 6 3" />
        <path d="M16 14v3" />
      </svg>
    );
  }
  if (id === "planejamento") {
    return (
      <svg {...common}>
        <rect x="6" y="8" width="14" height="10" rx="1.5" />
        <rect x="12" y="14" width="14" height="10" rx="1.5" />
        <path d="M16 18h6M16 21h4" />
      </svg>
    );
  }
  if (id === "obra") {
    return (
      <svg {...common}>
        <path d="M7 26V14l9-6 9 6v12" />
        <path d="M13 26v-7h6v7" />
        <path d="M7 18h18" />
      </svg>
    );
  }
  if (id === "infraestrutura") {
    return (
      <svg {...common}>
        <path d="M4 22h24" />
        <path d="M8 22V10M16 22V8M24 22V12" />
        <circle cx="8" cy="8" r="2" />
        <circle cx="16" cy="6" r="2" />
        <circle cx="24" cy="10" r="2" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M16 27s-8-6.2-8-12a8 8 0 0 1 16 0c0 5.8-8 12-8 12z" />
      <path d="M16 11c2 2 2 4 0 6-2-2-2-4 0-6z" />
    </svg>
  );
}
