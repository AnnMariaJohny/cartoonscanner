type BrandMarkProps = {
  compact?: boolean;
};

export default function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <span className={'brand-lockup' + (compact ? ' brand-lockup-compact' : '')}>
      <svg className="brand-icon" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 3 43 13.5v21L24 45 5 34.5v-21L24 3Z" />
        <path d="m5 13.5 19 11 19-11M24 24.5V45M14 8.5l19 11v9M34 14v9l-10 6" />
      </svg>
      <span className="brand-name">Carton<br />Scanner</span>
    </span>
  );
}
