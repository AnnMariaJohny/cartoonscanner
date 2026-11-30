import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';

/** CODE128 barcode as SVG. Check which format the existing labels use. */
export default function Barcode({ value, height = 70 }: { value: string; height?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [badValue, setBadValue] = useState<string | null>(null);
  const error = badValue === value;

  useEffect(() => {
    if (!ref.current) return;
    try {
      JsBarcode(ref.current, value, {
        format: 'CODE128',
        height,
        width: 2,
        displayValue: true,
        fontSize: 14,
        margin: 10, // white quiet zone, needed for handheld scanners
      });
    } catch {
      setBadValue(value);
    }
  }, [value, height]);

  return (
    <>
      <svg ref={ref} role="img" aria-label={'Barcode ' + value} style={error ? { display: 'none' } : undefined} />
      {error && <p role="alert">Cannot make a barcode from "{value}"</p>}
    </>
  );
}
