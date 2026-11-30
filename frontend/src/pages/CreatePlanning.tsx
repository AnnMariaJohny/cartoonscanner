// Step 1 (Dev 1): planning list and details — matching reference design exactly.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useWorkflow } from '../state/WorkflowContext';
import Button from '../components/Button';
import Spinner from '../components/Spinner';
import { PlanningArtwork, WarehouseArtwork } from '../components/PackArtwork';
import type { Planning } from '../types';

const isComplete = (p: Planning) => p.cartonsScanned >= p.cartonsTotal;

export default function CreatePlanning({ basePath = '' }: { basePath?: string }) {
  const navigate = useNavigate();
  const { planning, setPlanning } = useWorkflow();
  const [list, setList] = useState<Planning[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedNo, setSelectedNo] = useState(planning?.planningNo ?? '');

  useEffect(() => {
    api
      .listPlannings()
      .then((plannings) => {
        setList(plannings);
        setSelectedNo((current) => current || plannings[0]?.planningNo || '');
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const q = search.trim().toLowerCase();
  const shown = (list ?? []).filter((p) => [p.planningNo, p.contract, p.itemNo].some((v) => v.toLowerCase().includes(q)));
  const selected = list?.find((p) => p.planningNo === selectedNo) ?? null;
  const pct = (p: Planning) => (p.pcsPlanned ? Math.min(100, Math.round((p.cartonsScanned / p.pcsPlanned) * 100)) : 0);

  const start = async () => {
    if (!selected) return;
    try {
      const fresh = await api.getPlanning(selected.planningNo); // latest counts
      setPlanning(fresh);
      navigate(basePath + '/scan');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="planning-dashboard">
      <section className="panel planning-list-panel">
        <h1 className="panel-title">
          <span className="section-icon" aria-hidden="true">
            📋
          </span>{' '}
          Plannings
        </h1>
        <div className="panel-body planning-list-body">
          <p className="subtitle">Choose the planning to pack</p>
          <div className="field" style={{ marginBottom: 16 }}>
            <label className="sr-only" htmlFor="planning-search">
              Search planning
            </label>
            <input
              id="planning-search"
              value={search}
              placeholder="Search by planning no, contract or item"
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {error && (
            <p className="bar bar-error" role="alert">
              {error}
            </p>
          )}
          {!list && !error && <Spinner />}
          {list && shown.length === 0 && <p>No planning matches "{search}".</p>}
          {shown.length > 0 && (
            <ul className="list pick-list">
              {shown.map((p) => (
                <li key={p.planningNo}>
                  <button type="button" aria-pressed={p.planningNo === selectedNo} onClick={() => setSelectedNo(p.planningNo)}>
                    <span>
                      <strong>{p.planningNo}</strong>
                      <span className="planning-meta">
                        {' '}
                        · {p.contract}
                        <br />
                        {p.itemNo}
                      </span>
                    </span>
                    <span className={'chip ' + (isComplete(p) ? 'chip-ok' : 'chip-info')}>
                      {isComplete(p) ? 'Complete' : p.cartonsScanned + ' / ' + p.cartonsTotal}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <WarehouseArtwork />
      </section>

      <section className="panel planning-detail-panel">
        <div className="planning-detail-heading">
          <div>
            <h2 className="panel-title">
              <span className="section-icon" aria-hidden="true">
                📋
              </span>{' '}
              Planning details
            </h2>
            <p className="subtitle">Select a planning on the left to see its details.</p>
          </div>
          <PlanningArtwork />
        </div>
        <div className="panel-body planning-detail-body">
          {!selected ? (
            <p className="empty-selection">Choose a planning to view its packing progress.</p>
          ) : (
            <>
              <div className="planning-facts">
                <div>
                  <span>Planning No</span>
                  <strong>{selected.planningNo}</strong>
                </div>
                <div>
                  <span>Delivery No</span>
                  <strong>{selected.deliveryNo}</strong>
                </div>
                <div>
                  <span>Contract No</span>
                  <strong>{selected.contract}</strong>
                </div>
                <div>
                  <span>PCS Planned</span>
                  <strong>{selected.pcsPlanned}</strong>
                </div>
                <div>
                  <span>Item No</span>
                  <strong>{selected.itemNo}</strong>
                </div>
                <div>
                  <span>Carton Type</span>
                  <strong>{selected.cartonTypeName}</strong>
                </div>
              </div>
              <div className="packing-progress">
                <div className="progress-label">
                  <strong>
                    <span className="carton-glyph" aria-hidden="true">
                      📦
                    </span>{' '}
                    Packing Progress
                  </strong>
                  <span>
                    {selected.cartonsScanned} / {selected.pcsPlanned} Pieces
                  </span>
                </div>
                <div
                  className="progress"
                  role="progressbar"
                  aria-label="Packing progress"
                  aria-valuenow={pct(selected)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span style={{ width: pct(selected) + '%' }} />
                </div>
                <div className="progress-caption">{pct(selected)}%</div>
              </div>
              <div className="actions">
                <Button onClick={start} disabled={isComplete(selected)} style={{ width: '100%' }}>
                  <span aria-hidden="true">▶</span> {isComplete(selected) ? 'All cartons scanned' : 'Start carton scanning'}
                </Button>
                {(planning?.planningNo === selected.planningNo || selected.cartonsScanned > 0) && (
                  <Button variant="secondary" onClick={() => {
                    setPlanning(selected);
                    navigate(basePath + '/report');
                  }}>
                    View report
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
