// Steps 2, 3 and 4 on ONE screen (Dev 2, merged onto the v2 contract by Dev 3).
import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, usingMocks } from '../api';
import { useWorkflow } from '../state/WorkflowContext';
import { useScanSession } from '../state/ScanSession';
import { useScanFeedback } from '../hooks/useScanFeedback';
import ScannerInput, { type ScanSource } from '../components/ScannerInput';
import FlashOverlay from '../components/FlashOverlay';
import Button from '../components/Button';
import Input from '../components/Input';
import Modal from '../components/Modal';
import Tile from '../components/Tile';
import { FoldedBaniyanChip, HangtagCard, ScanningArtwork } from '../components/PackArtwork';
import { openLabel } from '../utils/barcode';
import { isDemo } from '../utils/demo';
import type { CartonType, ScanErrorCode, ScannedCarton, Supervisor } from '../types';

const ERROR_LABEL: Record<ScanErrorCode, string> = {
  ALREADY_SCANNED_CARTON: 'Already scanned',
  CONTRACT_MISMATCH: 'Contract mismatch',
  DUPLICATE_TAG: 'Duplicate',
  WRONG_BARCODE: 'Wrong barcode',
  OVER_SCANNED: 'Over scanned',
  SIZE_MISMATCH: 'Size mismatch',
  ITEM_MISMATCH: 'Item mismatch',
};

const TONES: Array<'white' | 'cream' | 'olive'> = ['white', 'cream', 'olive'];

type Msg = { kind: 'ok' | 'error'; text: string; link?: string } | null;

export default function CartonScanning({ basePath = '' }: { basePath?: string }) {
  const navigate = useNavigate();
  const { planning, setPlanning } = useWorkflow();
  const session = useScanSession();
  const { carton, tags, log, wrongPicks, locked, setup } = session;
  const { flash, signal, soundOn, setSoundOn } = useScanFeedback();

  const [types, setTypes] = useState<CartonType[]>([]);
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [cartons, setCartons] = useState<ScannedCarton[]>([]);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, setPending] = useState(0);
  const [removeMode, setRemoveMode] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sup, setSup] = useState({ id: '', password: '', error: '', busy: false });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const outerBusy = useRef(false);
  const devCounter = useRef(1);

  const planningNo = planning?.planningNo ?? '';

  useEffect(() => {
    if (!planningNo) return;
    session.begin(planningNo);
    api.listCartonTypes().then(setTypes).catch(() => setMsg({ kind: 'error', text: 'Could not load carton types' }));
    api.listSupervisors().then(setSupervisors).catch(() => undefined);
    api.listScannedCartons(planningNo).then(setCartons).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planningNo]);

  useEffect(() => {
    if (types.length && !setup.cartonType) {
      const t = types[0];
      session.setSetup({ cartonType: t.code, length: t.length, width: t.width, height: t.height });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [types, setup.cartonType]);

  if (!planning) return <Navigate to={basePath + '/plan'} replace />;

  const type = types.find((t) => t.code === setup.cartonType);
  const isOther = setup.cartonType === 'OTHER';
  const setupProblem = !setup.cartonType
    ? 'Choose a carton type'
    : isOther && !(setup.length > 0 && setup.width > 0 && setup.height > 0)
      ? 'Enter the carton length, width and height'
      : !(setup.pcsPlanned > 0)
        ? 'Enter PCS Planned'
        : '';
  const count = tags.length;
  const pcs = setup.pcsPlanned;
  const pct = pcs > 0 ? Math.min(100, Math.round((count / pcs) * 100)) : 0;
  const planningDone = planning.cartonsScanned >= planning.cartonsTotal;
  const saveProblem = locked
    ? 'Supervisor approval needed'
    : setupProblem || (count === 0 ? 'Scan the price tags' : count !== pcs ? `Scan ${pcs - count} more (or change PCS Planned)` : '');

  const openCartonLabel = (cartonNo: string) => {
    if (basePath === '/demo') {
      return window.open('/demo/label/' + encodeURIComponent(cartonNo), '_blank') !== null;
    }
    return openLabel(cartonNo);
  };

  // ---- Step 2: outer carton ----
  const handleOuter = async (code: string) => {
    if (outerBusy.current) return;
    outerBusy.current = true;
    setPending((n) => n + 1);
    try {
      const r = await api.scanOuterCarton(code, planning.planningNo);
      if (r.ok && r.carton) {
        session.setCarton(r.carton);
        setMsg({ kind: 'ok', text: 'Carton ' + code + ' ready. Scan the baniyan price tags.' });
        signal('ok');
      } else {
        setMsg({ kind: 'error', text: (r.error?.message ?? 'Carton rejected') + ': ' + code });
        signal('error');
      }
    } catch {
      setMsg({ kind: 'error', text: 'Could not reach the server. Scan the carton again.' });
      signal('error');
    } finally {
      outerBusy.current = false;
      setPending((n) => n - 1);
    }
  };

  // ---- Step 3: price tags ----
  const handleTag = (code: string, source: ScanSource) => {
    if (removeMode) {
      const ok = session.removeTag(code);
      setMsg(ok ? { kind: 'ok', text: 'Removed ' + code } : { kind: 'error', text: code + ' is not in this carton' });
      signal(ok ? 'ok' : 'error');
      return;
    }
    setPending((n) => n + 1);
    queue.current = queue.current.then(async () => {
      const s = session.get();
      try {
        if (s.locked || !s.carton) return;
        const r = await api.scanPriceTag(code, s.carton, s.tags, s.setup.pcsPlanned, s.planningNo);
        if (r.ok && r.tag) {
          session.addTag(r.tag, source);
          setMsg(null);
          signal('ok');
        } else if (r.error) {
          session.reject(code, r.error, source);
          setMsg({ kind: 'error', text: r.error.message + ': ' + code });
          signal('error');
        }
      } catch {
        setMsg({ kind: 'error', text: 'Could not reach the server. ' + code + ' was NOT counted. Scan it again.' });
        signal('error');
      } finally {
        setPending((n) => n - 1);
      }
    });
  };

  // ---- Critical error: supervisor password ----
  const approve = async () => {
    setSup((v) => ({ ...v, busy: true, error: '' }));
    try {
      const r = await api.verifySupervisor(
        sup.id, sup.password,
        locked ? { barcode: locked.barcode, planningNo, code: locked.error?.code ?? '' } : undefined,
      );
      if (!r.ok) {
        setSup((v) => ({ ...v, busy: false, password: '', error: (r as { message?: string }).message || 'Wrong password' }));
        return;
      }
      session.unlock(supervisors.find((s) => s.id === sup.id)?.name ?? sup.id);
      setSup({ id: '', password: '', error: '', busy: false });
      setMsg({ kind: 'ok', text: 'Approved. Put the wrong piece aside and continue scanning.' });
    } catch {
      setSup((v) => ({ ...v, busy: false, error: 'Could not reach the server' }));
    }
  };

  // ---- Step 4: save ----
  const save = async () => {
    const s = session.get();
    if (!s.carton || saveProblem) return;
    setSaving(true);
    try {
      const row = await api.saveCarton({
        requestId: s.requestId,
        planningNo: planning.planningNo,
        outerBarcode: s.carton.barcode,
        cartonType: s.setup.cartonType,
        length: s.setup.length,
        width: s.setup.width,
        height: s.setup.height,
        pcsPlanned: s.setup.pcsPlanned,
        tags: s.tags,
      });
      const opened = openCartonLabel(row.cartonNo);
      session.nextCarton();
      setRemoveMode(false);
      setMsg({
        kind: 'ok',
        text: 'Saved ' + row.cartonNo + '. ' + (opened ? 'Label opened in a new tab.' : 'Pop-up blocked:'),
        link: opened ? undefined : row.cartonNo,
      });
      signal('ok');
      setCartons(await api.listScannedCartons(planning.planningNo));
      setPlanning(await api.getPlanning(planning.planningNo));
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message + '. Your scans are kept. Press Save again.' });
      signal('error');
    } finally {
      setSaving(false);
    }
  };

  const chooseType = (code: string) => {
    const t = types.find((x) => x.code === code);
    session.setSetup({ cartonType: code, length: t?.length ?? 0, width: t?.width ?? 0, height: t?.height ?? 0 });
  };

  const devTag = (suffix = '') => {
    const n = devCounter.current++;
    handleTag('8901230' + String(n).padStart(3, '0') + suffix, 'manual');
  };

  const shownLog = [...log].reverse();
  const latestTag = tags[tags.length - 1];
  const previewCode = latestTag?.barcode ?? carton?.barcode ?? '8901230001';
  const previewCaption = latestTag
    ? `Verified piece #${tags.length}`
    : carton
      ? `Outer Carton · Box #${carton.boxSerialNo}`
      : 'Sample Baniyan Hangtag';
  const shownBaniyanCount = Math.min(Math.max(pcs || 6, tags.length), 12);

  return (
    <>
      <section className="panel" style={{ marginBottom: 22 }}>
        <div className="screen-hero-heading">
          <div>
            <h1 className="panel-title">
              <span className="section-icon" aria-hidden="true">
                ▣
              </span>{' '}
              Carton &amp; Baniyan Scanning
            </h1>
            <p className="subtitle">
              Planning {planning.planningNo} · Contract {planning.contract} · Item {planning.itemNo} — Scan outer box, pack folded baniyans, verify each hangtag.
            </p>
          </div>
          <ScanningArtwork />
        </div>
      </section>

      <div className="tiles" style={{ marginBottom: 24 }}>
        <Tile title="Contract">{planning.contract}</Tile>
        <Tile title="Item No">{planning.itemNo}</Tile>
        <Tile title="Size">{carton?.size ?? '-'}</Tile>
        <Tile title="ID">{carton?.id ?? '-'}</Tile>
        <Tile variant="green" title="Box Serial No">
          {carton?.boxSerialNo ?? '-'}
        </Tile>
        <Tile variant="green" title="No. of Ctns [Scanned]">
          {planning.cartonsScanned} / {planning.cartonsTotal}
        </Tile>
      </div>

      <div className="columns">
        <section className={'panel' + (removeMode ? ' panel-remove' : '')}>
          <FlashOverlay flash={flash} />
          {!carton ? (
            <>
              <h2 className="panel-title">Scan outer carton</h2>
              <div className="panel-body">
                <p className="subtitle">
                  Planning {planning.planningNo} · {planning.itemNo}
                </p>
                {planningDone && (
                  <p className="bar bar-ok">
                    All {planning.cartonsTotal} cartons are packed.{' '}
                    <button type="button" className="link" onClick={() => navigate(basePath + '/report')}>
                      Open the report
                    </button>
                  </p>
                )}
                <ScannerInput
                  id="outer"
                  label="Scan carton barcode"
                  placeholder="Scan the outer carton"
                  onScan={handleOuter}
                  busy={pending > 0}
                />
                <div className="baniyan-pack-strip" style={{ marginTop: 18 }}>
                  <div className="baniyan-pack-meta">
                    <strong>Live Hangtag &amp; Box Preview</strong>
                    <span>Scan an outer box barcode to begin packing folded baniyans inside.</span>
                  </div>
                  <HangtagCard code={previewCode} itemNo={planning.itemNo} caption={previewCaption} />
                </div>
              </div>
            </>
          ) : (
            <>
              <h2 className="panel-title">{removeMode ? 'Remove price tags' : 'Scan price tags'}</h2>
              <div className="panel-body">
                <p className="subtitle">
                  Carton {carton.barcode} · Size {carton.size} · ID {carton.id}
                </p>

                <div className="setup">
                  <div className="field">
                    <label htmlFor="ctype">Carton type</label>
                    <select id="ctype" value={setup.cartonType} onChange={(e) => chooseType(e.target.value)}>
                      {types.length === 0 && <option value={setup.cartonType}>Loading...</option>}
                      {types.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Input
                    id="pcs"
                    label="PCS Planned"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={pcs || ''}
                    onChange={(e) => session.setSetup({ pcsPlanned: Number(e.target.value) })}
                  />
                </div>
                {isOther && (
                  <div className="dims">
                    {(['length', 'width', 'height'] as const).map((k) => (
                      <Input
                        key={k}
                        id={'dim-' + k}
                        label={k[0].toUpperCase() + k.slice(1) + ' (cm)'}
                        type="number"
                        min={1}
                        value={setup[k] || ''}
                        onChange={(e) => session.setSetup({ [k]: Number(e.target.value) })}
                      />
                    ))}
                  </div>
                )}
                {!isOther && type && (
                  <p className="hint" style={{ marginTop: 8 }}>
                    {type.length} × {type.width} × {type.height} cm
                  </p>
                )}

                <div style={{ marginTop: 20 }}>
                  <ScannerInput
                    id="tag"
                    label={removeMode ? 'Scan a tag to REMOVE it' : 'Scan baniyan price tag'}
                    onScan={handleTag}
                    busy={pending > 0}
                    disabled={!!locked || !!setupProblem}
                  />
                </div>
                {setupProblem && <p className="hint">{setupProblem} to start scanning.</p>}

                <div className="baniyan-pack-strip" style={{ marginTop: 18 }}>
                  <div className="baniyan-pack-meta">
                    <strong>
                      Packed Baniyans ({count} / {pcs || '?'})
                    </strong>
                    <div className="baniyan-grid" aria-label="Packed cotton baniyans">
                      {Array.from({ length: shownBaniyanCount }).map((_, idx) => {
                        const packed = idx < count;
                        return packed ? (
                          <FoldedBaniyanChip
                            key={idx}
                            index={idx}
                            code={tags[idx]?.barcode}
                            tone={TONES[idx % TONES.length]}
                          />
                        ) : (
                          <div key={idx} className="baniyan-slot" title={`Waiting for piece #${idx + 1}`}>
                            #{idx + 1}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <HangtagCard code={previewCode} itemNo={planning.itemNo} size={carton.size} caption={previewCaption} />
                </div>

                <p style={{ fontWeight: 700, margin: '18px 0 8px' }}>
                  {count} of {pcs || '?'} scanned
                </p>
                <div className="progress" role="progressbar" aria-valuenow={count} aria-valuemin={0} aria-valuemax={pcs}>
                  <span style={{ width: pct + '%' }} />
                </div>
              </div>
            </>
          )}

          <div className="panel-body" style={{ paddingTop: 0 }}>
            {msg && (
              <p className={'bar bar-' + msg.kind} role={msg.kind === 'error' ? 'alert' : 'status'}>
                {msg.text}{' '}
                {msg.link && (
                  <button type="button" className="link" onClick={() => openCartonLabel(msg.link!)}>
                    Open label {msg.link}
                  </button>
                )}
              </p>
            )}

            {carton && (
              <>
                <Button style={{ width: '100%' }} onClick={save} disabled={!!saveProblem || saving || removeMode}>
                  {saving ? 'Saving...' : 'Save carton'}
                </Button>
                {saveProblem && !setupProblem && <p className="hint">{saveProblem}</p>}
                <div className="actions">
                  <Button
                    variant={removeMode ? 'danger' : 'secondary'}
                    onClick={() => setRemoveMode((m) => !m)}
                    disabled={count === 0 && !removeMode}
                  >
                    {removeMode ? 'Done removing' : 'Remove piece'}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={count === 0 || !!locked}
                    onClick={() => {
                      const t = session.undoLast();
                      if (t) setMsg({ kind: 'ok', text: 'Undone: ' + t.barcode });
                    }}
                  >
                    Undo last tag
                  </Button>
                  {!confirmCancel ? (
                    <Button variant="secondary" onClick={() => setConfirmCancel(true)}>
                      Cancel carton
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="danger"
                        onClick={() => {
                          session.nextCarton();
                          setConfirmCancel(false);
                          setRemoveMode(false);
                          setMsg({ kind: 'ok', text: 'Carton cancelled. Nothing was saved.' });
                        }}
                      >
                        Yes, cancel
                      </Button>
                      <Button variant="secondary" onClick={() => setConfirmCancel(false)}>
                        Keep scanning
                      </Button>
                    </>
                  )}
                </div>
              </>
            )}

            <label className="toggle">
              <input type="checkbox" checked={soundOn} onChange={(e) => setSoundOn(e.target.checked)} /> Sound feedback
            </label>

            {(import.meta.env.DEV || isDemo() || basePath === '/demo') && usingMocks() && (
              <div className="dev-tools">
                <b>Test buttons (no scanner needed)</b>
                <div className="actions" style={{ marginTop: 8 }}>
                  {!carton ? (
                    <>
                      <button type="button" onClick={() => handleOuter('BOX-' + Date.now().toString().slice(-6))}>
                        New carton
                      </button>
                      <button type="button" onClick={() => handleOuter('ALREADY1')}>
                        Already scanned
                      </button>
                      <button type="button" onClick={() => handleOuter('OTHERCONTRACT')}>
                        Other contract
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => devTag()}>
                        + valid tag
                      </button>
                      <button
                        type="button"
                        onClick={() => tags.length && handleTag(tags[tags.length - 1].barcode, 'manual')}
                      >
                        Duplicate
                      </button>
                      <button type="button" onClick={() => handleTag('1234567', 'manual')}>
                        Wrong barcode
                      </button>
                      <button type="button" onClick={() => devTag('X')}>
                        Size mismatch
                      </button>
                      <button type="button" onClick={() => devTag('Y')}>
                        Item mismatch
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title">Scanned price tags</h2>
          <div className="panel-body">
            {log.length === 0 ? (
              <p className="subtitle">{carton ? 'Scan the first baniyan price tag to start.' : 'Scan an outer carton first.'}</p>
            ) : (
              <div className="table-wrap">
                <table className="grid">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Barcode</th>
                      <th>Size</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownLog.map((l) => {
                      const tag = tags.find((t) => t.barcode === l.barcode);
                      return (
                        <tr key={l.scanId} className={l.ok ? '' : 'row-bad'}>
                          <td>{l.seq}</td>
                          <td>
                            <code className="barcode-code">{l.barcode}</code>
                          </td>
                          <td>{l.ok ? (tag?.size ?? carton?.size ?? '-') : '-'}</td>
                          <td>
                            <span className={'chip ' + (l.removed ? 'chip-warn' : l.ok ? 'chip-ok' : 'chip-error')}>
                              {l.removed ? 'Removed' : l.ok ? 'OK' : ERROR_LABEL[l.error!.code]}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {wrongPicks.length > 0 && (
              <>
                <h3 style={{ marginTop: 24 }}>Wrong pick</h3>
                <table className="grid">
                  <thead>
                    <tr>
                      <th>Barcode</th>
                      <th>Problem</th>
                      <th>Approved by</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wrongPicks.map((w, i) => (
                      <tr key={i}>
                        <td>{w.barcode}</td>
                        <td>
                          <span className="chip chip-error">{ERROR_LABEL[w.error.code]}</span>
                        </td>
                        <td>{w.supervisor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 28 }}>
        <h2 className="panel-title">Scanned cartons</h2>
        <div className="panel-body">
          {cartons.length === 0 ? (
            <p className="subtitle">No cartons saved yet for this planning.</p>
          ) : (
            <table className="grid">
              <thead>
                <tr>
                  <th>Carton No</th>
                  <th>Option Size</th>
                  <th>Carton Type</th>
                  <th>L×W×H</th>
                  <th>Pack Qty</th>
                  <th>Pack Time</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...cartons].reverse().map((c) => (
                  <tr key={c.cartonNo}>
                    <td>{c.cartonNo}</td>
                    <td>{c.optionSize}</td>
                    <td>{c.cartonType}</td>
                    <td>
                      {c.length}×{c.width}×{c.height}
                    </td>
                    <td>{c.packQty}</td>
                    <td>{new Date(c.packTime).toLocaleString()}</td>
                    <td>
                      <Button
                        variant="secondary"
                        style={{ height: 36, padding: '0 14px', fontSize: 14 }}
                        onClick={() => openCartonLabel(c.cartonNo)}
                      >
                        Label
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <Modal
        open={!!locked}
        title="Supervisor approval"
        dismissable={false}
        onClose={() => undefined}
        onOk={approve}
        okText={sup.busy ? 'Checking...' : 'Approve'}
        okDisabled={!sup.id || !sup.password || sup.busy}
      >
        <p className="bar bar-error" style={{ marginTop: 0 }}>
          {locked?.message}: {locked?.barcode}
        </p>
        <p className="subtitle">Scanning is locked. A supervisor must approve before you continue. Put the wrong piece aside.</p>
        <div className="field">
          <label htmlFor="sup">Supervisor</label>
          <select id="sup" value={sup.id} onChange={(e) => setSup((v) => ({ ...v, id: e.target.value }))}>
            <option value="">Choose...</option>
            {supervisors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <Input
          id="sup-pass"
          label="Password"
          type="password"
          autoComplete="off"
          value={sup.password}
          onChange={(e) => setSup((v) => ({ ...v, password: e.target.value }))}
        />
        {sup.error && (
          <p className="bar bar-error" role="alert">
            {sup.error}
          </p>
        )}
      </Modal>
    </>
  );
}
