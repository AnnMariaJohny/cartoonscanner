// Step 6 (Dev 1): planning summary, saved cartons, print/export.
import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useWorkflow } from '../state/WorkflowContext';
import Button from '../components/Button';
import Tile from '../components/Tile';
import Spinner from '../components/Spinner';
import { ReportArtwork } from '../components/PackArtwork';
import { openLabel } from '../utils/barcode';
import type { Report, ScannedCarton } from '../types';

function downloadCsv(planningNo: string, rows: ScannedCarton[]) {
  const head = ['Carton No', 'Size', 'Carton Type', 'Length', 'Width', 'Height', 'Pack Qty', 'Pack Time'];
  const body = rows.map((r) => [r.cartonNo, r.optionSize, r.cartonType, r.length, r.width, r.height, r.packQty, r.packTime]);
  const csv = [head, ...body].map((line) => line.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'report-' + planningNo + '.csv' });
  a.click();
  URL.revokeObjectURL(url);
}

export default function CompleteReport({ basePath = '' }: { basePath?: string }) {
  const navigate = useNavigate();
  const { planning, setPlanning } = useWorkflow();
  const [report, setReport] = useState<Report | null>(null);
  const [rows, setRows] = useState<ScannedCarton[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!planning) return;
    Promise.all([api.getReport(planning.planningNo), api.listScannedCartons(planning.planningNo)])
      .then(([r, c]) => {
        setReport(r);
        setRows(c);
      })
      .catch((e: Error) => setError(e.message));
  }, [planning]);

  if (!planning) return <Navigate to={basePath + '/plan'} replace />;
  if (error)
    return (
      <p className="bar bar-error" role="alert">
        {error}
      </p>
    );
  if (!report) return <Spinner />;

  const pct = report.planned ? Math.min(100, Math.round((report.cartonsSaved / report.planned) * 100)) : 0;
  const done = report.cartonsSaved >= report.planned;

  const finish = () => {
    if (basePath === '/demo') {
      navigate('/demo/plan');
      return;
    }
    setPlanning(null);
    navigate('/plan');
  };

  const viewLabel = (cartonNo: string) => {
    if (basePath === '/demo') {
      navigate('/demo/label/' + encodeURIComponent(cartonNo));
    } else {
      openLabel(cartonNo);
    }
  };

  return (
    <section className="panel">
      <div className="screen-hero-heading">
        <div>
          <h1 className="panel-title">
            <span className="section-icon" aria-hidden="true">
              ☑
            </span>{' '}
            Planning report
          </h1>
          <p className="subtitle">
            Planning {report.planningNo} · {planning.contract} · {planning.itemNo}
          </p>
        </div>
        <ReportArtwork />
      </div>

      <div className="panel-body">
        <div className="tiles" style={{ marginBottom: 20 }}>
          <Tile title="Cartons planned">{report.planned}</Tile>
          <Tile title="Cartons saved">{report.cartonsSaved}</Tile>
          <Tile variant="green" title="Baniyan pieces packed">
            {report.scanned}
          </Tile>
          <Tile variant="green" title="Scan errors">
            {report.errors}
          </Tile>
        </div>

        <p style={{ fontWeight: 600, margin: '0 0 8px' }}>
          {report.cartonsSaved} of {report.planned} cartons ({pct}%)
        </p>
        <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: pct + '%' }} />
        </div>
        <p className={'bar ' + (done ? 'bar-ok' : 'bar-error')} role="status">
          {done ? 'All planned cartons are packed.' : report.planned - report.cartonsSaved + ' cartons still to pack.'}
        </p>

        <h2 style={{ marginTop: 28 }}>Saved cartons</h2>
        {rows.length === 0 ? (
          <p>No cartons saved yet.</p>
        ) : (
          <table className="grid">
            <thead>
              <tr>
                <th>Carton No</th>
                <th>Size</th>
                <th>Type</th>
                <th>L×W×H</th>
                <th>Qty</th>
                <th>Packed</th>
                <th className="no-print" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.cartonNo}>
                  <td>{r.cartonNo}</td>
                  <td>{r.optionSize}</td>
                  <td>{r.cartonType}</td>
                  <td>
                    {r.length}×{r.width}×{r.height}
                  </td>
                  <td>{r.packQty}</td>
                  <td>{new Date(r.packTime).toLocaleString()}</td>
                  <td className="no-print">
                    <Button
                      variant="secondary"
                      style={{ height: 36, padding: '0 14px', fontSize: 14 }}
                      onClick={() => viewLabel(r.cartonNo)}
                    >
                      Label
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="actions no-print">
          {!done && <Button onClick={() => navigate(basePath + '/scan')}>Continue scanning</Button>}
          <Button variant="secondary" onClick={() => window.print()}>
            Print report
          </Button>
          <Button variant="secondary" disabled={rows.length === 0} onClick={() => downloadCsv(report.planningNo, rows)}>
            Download CSV
          </Button>
          <Button variant={done ? 'primary' : 'secondary'} onClick={finish}>
            Finish planning
          </Button>
        </div>
      </div>
    </section>
  );
}
