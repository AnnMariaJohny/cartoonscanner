import type { ReactNode, CSSProperties } from 'react';

/** Pastel box for key values. blue = info (Contract, Item No, Size, ID), green = counts/progress. */
export default function Tile({ variant = 'blue', title, children, style }: {
  variant?: 'blue' | 'green';
  title?: string;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div className={'tile tile-' + variant} style={style}>
      <div className="tile-value">{children}</div>
      {title && <div className="tile-title">{title}</div>}
    </div>
  );
}
