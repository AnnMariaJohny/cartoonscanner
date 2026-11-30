import loginSceneUrl from '../assets/login-scene.png';
import planningGarmentsUrl from '../assets/planning-garments.png';
import warehouseCartonsUrl from '../assets/warehouse-cartons.png';
import scanningSceneUrl from '../assets/scanning-scene.png';
import labelsSceneUrl from '../assets/labels-scene.png';
import reportSceneUrl from '../assets/report-scene.png';
import Barcode from './Barcode';

export function LoginArtwork() {
  return (
    <img
      className="login-artwork"
      src={loginSceneUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

export function PlanningArtwork() {
  return (
    <img
      className="planning-artwork"
      src={planningGarmentsUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

export function WarehouseArtwork() {
  return (
    <div className="warehouse-backdrop" aria-hidden="true">
      <img src={warehouseCartonsUrl} alt="" draggable={false} />
      <p className="warehouse-quote">
        Scan Smart.
        <br />
        Pack Right.
      </p>
    </div>
  );
}

export function ScanningArtwork() {
  return (
    <img
      className="planning-artwork screen-hero-artwork"
      src={scanningSceneUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

export function LabelsArtwork() {
  return (
    <img
      className="planning-artwork screen-hero-artwork"
      src={labelsSceneUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

export function ReportArtwork() {
  return (
    <img
      className="planning-artwork screen-hero-artwork"
      src={reportSceneUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

/** Realistic die-cut cotton hangtag with live CODE128 barcode for interactive scan previews. */
export function HangtagCard({
  code,
  caption,
  itemNo,
  size,
}: {
  code: string;
  caption?: string;
  itemNo?: string;
  size?: string;
}) {
  return (
    <div className="hangtag-card" aria-label={`Price tag ${code}`}>
      <span className="hangtag-eyelet" aria-hidden="true" />
      <div className="hangtag-meta">
        <span>{itemNo || 'COTTON BANIYAN'}</span>
        {size && <strong>SZ {size}</strong>}
      </div>
      <div className="hangtag-barcode">
        <Barcode value={code} height={42} />
      </div>
      {caption && <div className="hangtag-caption">{caption}</div>}
    </div>
  );
}

/** Realistic mini folded cotton baniyan swatch representing packed pieces. */
export function FoldedBaniyanChip({
  index,
  code,
  tone = 'olive',
}: {
  index: number;
  code?: string;
  tone?: 'white' | 'cream' | 'olive';
}) {
  return (
    <div className={`baniyan-chip baniyan-chip-${tone}`} title={code ? `Piece #${index + 1}: ${code}` : `Piece #${index + 1}`}>
      <span className="baniyan-rib-surface" aria-hidden="true" />
      <span className="baniyan-neck" aria-hidden="true" />
      <span className="baniyan-label-tag" aria-hidden="true" />
      <span className="baniyan-index">#{index + 1}</span>
    </div>
  );
}
