// Step 5: Print Carton Label (Dev 3).
// Opens in its own tab via window.open('/label/' + cartonNo, '_blank'), or inside /demo/label/:cartonNo.
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import Barcode from '../components/Barcode';
import Button from '../components/Button';
import Spinner from '../components/Spinner';
import { LabelsArtwork } from '../components/PackArtwork';
import type { CartonLabel, ScannedCarton } from '../types';

const SIZES = [
  { key: '100x150', w: 100, h: 150, barcodeHeight: 70 },
  { key: '100x100', w: 100, h: 100, barcodeHeight: 50 },
];
const SIZE_KEY = 'labelSize';

function formatTime(iso: string) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export default function PrintLabel({
  demoDefaultCarton,
  basePath = '',
}: {
  demoDefaultCarton?: string;
  basePath?: string;
}) {
  const navigate = useNavigate();
  const params = useParams();
  const cartonNo = params.cartonNo || demoDefaultCarton || '';

  const [label, setLabel] = useState<CartonLabel | null>(null);
  const [savedCartons, setSavedCartons] = useState<ScannedCarton[]>([]);
  const [failed, setFailed] = useState<{ for: string; message: string } | null>(null);
  const error = failed?.for === cartonNo ? failed.message : '';
  const [sizeKey, setSizeKey] = useState(() => localStorage.getItem(SIZE_KEY) ?? SIZES[0].key);
  const size = SIZES.find((s) => s.key === sizeKey) ?? SIZES[0];

  useEffect(() => {
    if (!cartonNo) return;
    let alive = true;
    api
      .getLabel(cartonNo)
      .then((l) => alive && setLabel(l))
      .catch((e: Error) => alive && setFailed({ for: cartonNo, message: e.message }));
    return () => {
      alive = false;
    };
  }, [cartonNo]);

  useEffect(() => {
    if (basePath === '/demo') {
      api.listScannedCartons('202600001').then(setSavedCartons).catch(() => undefined);
    }
  }, [basePath]);

  useEffect(() => {
    if (cartonNo) document.title = 'Label ' + cartonNo;
  }, [cartonNo]);

  const changeSize = (key: string) => {
    setSizeKey(key);
    localStorage.setItem(SIZE_KEY, key);
  };

  const nextCarton = () => {
    if (basePath === '/demo') {
      navigate('/demo/scan');
    } else if (window.opener) {
      window.opener.focus();
      window.close();
    } else {
      window.location.href = '/scan';
    }
  };

  if (error) {
    return (
      <div className="app-main">
        <p className="bar bar-error" role="alert">
          {error}
        </p>
        <p>Check the carton number in the address bar and that the carton was saved.</p>
        <Button variant="secondary" onClick={nextCarton}>
          Back to scanning
        </Button>
      </div>
    );
  }
  if (!label || label.cartonNo !== cartonNo) {
    return (
      <div className="app-main">
        <Spinner text="Loading label..." />
      </div>
    );
  }

  return (
    <div className="label-page">
      <style>{`@page { size: ${size.w}mm ${size.h}mm; margin: 0; }`}</style>

      <div className="label-kraft-backing">
        <div className="label-box" style={{ width: size.w + 'mm', height: size.h + 'mm' }}>
          <div className="kicker">CARTON</div>
          <div className="carton-no">{label.cartonNo}</div>
          <Barcode value={label.barcode} height={size.barcodeHeight} />
          <div className="main-line">
            Item {label.itemNo} · Size {label.size} · Qty {label.packQty}
          </div>
          <div className="sub-line">Contract {label.contract}</div>
          <dl>
            <dt>ID</dt>
            <dd>{label.id}</dd>
            <dt>Box No</dt>
            <dd>{label.boxSerialNo}</dd>
            <dt>Packed</dt>
            <dd>{formatTime(label.packTime)}</dd>
          </dl>
        </div>
      </div>

      <section className="panel no-print" aria-labelledby="print-title">
        <div className="screen-hero-heading">
          <div>
            <h1 className="panel-title" id="print-title">
              Print carton label
            </h1>
            <p className="subtitle">Paste the thermal sticker on the sealed kraft carton.</p>
          </div>
          <LabelsArtwork />
        </div>
        <div className="panel-body">
          {basePath === '/demo' && savedCartons.length > 0 && (
            <div className="field" style={{ marginBottom: 16 }}>
              <label htmlFor="demo-carton-pick">Preview saved carton</label>
              <select
                id="demo-carton-pick"
                value={cartonNo}
                onChange={(e) => navigate('/demo/label/' + encodeURIComponent(e.target.value))}
              >
                {savedCartons.map((c) => (
                  <option key={c.cartonNo} value={c.cartonNo}>
                    {c.cartonNo} ({c.packQty} pcs · {c.cartonType})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field">
            <label htmlFor="label-size">Label size</label>
            <select id="label-size" value={size.key} onChange={(e) => changeSize(e.target.value)}>
              {SIZES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.w} × {s.h} mm
                </option>
              ))}
            </select>
          </div>
          <div className="actions">
            <Button onClick={() => window.print()} autoFocus>
              Print label
            </Button>
            <Button variant="secondary" onClick={nextCarton}>
              Next carton
            </Button>
            {basePath === '/demo' && (
              <Button variant="secondary" onClick={() => navigate('/demo/labels')}>
                Back to 5 Labels
              </Button>
            )}
          </div>
          <p className="hint">
            Print from Chrome or Edge (not VS Code). In the print window set Margins to None and Scale to 100%.
          </p>
        </div>
      </section>
    </div>
  );
}
