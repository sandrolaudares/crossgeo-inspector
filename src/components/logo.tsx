import Link from "next/link";

export function Mark({ className = "size-8", inverted = false }: { className?: string; inverted?: boolean }) {
  const badge = inverted ? "#ffffff" : "#0B5D3B";
  const ink = inverted ? "#0B5D3B" : "#ffffff";
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill={badge} />
      <path
        d="M7 21c3.2-6 5.2-8 9-8s5.8 2 9 8"
        fill="none"
        stroke={ink}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M16 6.2c2.3 0 4.1 1.8 4.1 4.2 0 3.1-4.1 7.6-4.1 7.6s-4.1-4.5-4.1-7.6c0-2.4 1.8-4.2 4.1-4.2z"
        fill={ink}
      />
      <circle cx="16" cy="10.4" r="1.5" fill={badge} />
    </svg>
  );
}

export function Logo({
  href = "/",
  inverted = false,
  compact = false,
}: {
  href?: string;
  inverted?: boolean;
  compact?: boolean;
}) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 ${inverted ? "text-white" : "text-primary"}`}>
      <Mark inverted={inverted} />
      <span className={`font-heading text-lg leading-none font-semibold tracking-tight ${inverted ? "text-white" : "text-ink"}`}>
        CrossGeo
        {compact ? null : <span className="font-medium"> Inspector</span>}
      </span>
    </Link>
  );
}
