// Step 5 list (Dev 3): every saved carton of the selected planning, with Reprint & live sticker preview.
import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useWorkflow } from '../state/WorkflowContext';
import Barcode from '../components/Barcode';
import Button from '../components/Button';
import Spinner from '../components/Spinner';
import { LabelsArtwork } from '../components/PackArtwork';
import { openLabel } from '../utils/barcode';
import type { ScannedCarton } from '../types';

export default function Labels({ basePath = '' }: { basePath?: string }) {
  const navigate = useNavigate();
  const { planning } = useWorkflow();
  const [rows, setRows] = useState<ScannedCarton[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [selectedCartonNo, setSelectedCartonNo] = useState('');

  useEffect(() => {
    if (!planning) return;
    api
      .listScannedCartons(planning.planningNo)
      .then((data) => {
        setRows(data);
        if (data.length) setSelectedCartonNo(data[data.length - 1].cartonNo);
      })
      .catch((e: Error) => setError(e.message));
  }, [planning]);

  if (!planning) return <Navigate to={basePath + '/plan'} replace />;

  const shown = (rows ?? [])
    .filter((r) => r.cartonNo.toLowerCase().includes(filter.trim().toLowerCase()))
    .slice()
    .reverse(); // newest first

  const previewRow = shown.find((r) => r.cartonNo === selectedCartonNo) ?? shown[0] ?? null;

  const openPrintPage = (cartonNo: string) => {
    if (basePath === '/demo') {
      navigate('/demo/label/' + encodeURIComponent(cartonNo));
    } else {
      openLabel(cartonNo);
    }
  };

  return (
    <div className="labels-layout">
      <section className="panel">
        <div className="screen-hero-heading">
          <div>
            <h1 className="panel-title">
              <span className="section-icon" aria-hidden="true">
                🏷
              </span>{' '}
              Carton labels
            </h1>
            <p className="subtitle">
              Planning {planning.planningNo} · reprint any saved carton&apos;s thermal barcode sticker
            </p>
          </div>
          <LabelsArtwork />
        </div>

        <div className="panel-body">
          {error && (
            <p className="bar bar-error" role="alert">
              {error}
            </p>
          )}
          {!rows && !error && <Spinner />}
          {rows && rows.length === 0 && <p>No cartons saved yet for this planning.</p>}
          {rows && rows.length > 0 && (
            <>
              <div className="field" style={{ maxWidth: 320, marginBottom: 14 }}>
                <label htmlFor="label-filter">Find carton</label>
                <input
                  id="label-filter"
                  value={filter}
                  placeholder="CTN-10001"
                  onChange={(e) => setFilter(e.target.value)}
                />
              </div>
              <table className="grid">
                <thead>
                  <tr>
                    <th>Carton No</th>
                    <th>Size</th>
                    <th>Type</th>
                    <th>Qty</th>
                    <th>Packed</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr
                      key={r.cartonNo}
                      className={previewRow?.cartonNo === r.cartonNo ? 'row-selected' : ''}
                      onClick={() => setSelectedCartonNo(r.cartonNo)}
                    >
                      <td>
                        <strong>{r.cartonNo}</strong>
                      </td>
                      <td>{r.optionSize}</td>
                      <td>{r.cartonType}</td>
                      <td>{r.packQty} pcs</td>
                      <td>{new Date(r.packTime).toLocaleString()}</td>
                      <td>
                        <div className="actions" style={{ marginTop: 0 }}>
                          <Button
                            variant="secondary"
                            style={{ height: 36, padding: '0 14px', fontSize: 13 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openPrintPage(r.cartonNo);
                            }}
                          >
                            {basePath === '/demo' ? 'Open Label' : 'Reprint'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {shown.length === 0 && <p>No carton matches "{filter}".</p>}
            </>
          )}
        </div>
      </section>

      {previewRow && (
        <aside className="panel label-preview-panel">
          <h2 className="panel-title" style={{ fontSize: 22 }}>
            Live Sticker Preview
          </h2>
          <div className="panel-body">
            <p className="subtitle" style={{ marginBottom: 14 }}>
              Thermal carton barcode sticker for <strong>{previewRow.cartonNo}</strong>
            </p>
            <div className="kraft-sticker-frame">
              <div className="label-sticker-mini">
                <div className="kicker">CARTON LABEL · {planning.contract}</div>
                <div className="carton-no">{previewRow.cartonNo}</div>
                <Barcode value={previewRow.cartonNo} height={54} />
                <div className="main-line">
                  Item {planning.itemNo} · Size {previewRow.optionSize} · Qty {previewRow.packQty}
                </div>
                <div className="sub-line">
                  {previewRow.cartonType} ({previewRow.length}×{previewRow.width}×{previewRow.height} cm)
                </div>
              </div>
            </div>
            <div className="actions" style={{ marginTop: 18 }}>
              <Button style={{ width: '100%' }} onClick={() => openPrintPage(previewRow.cartonNo)}>
                Print / Full Label View →
              </Button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
