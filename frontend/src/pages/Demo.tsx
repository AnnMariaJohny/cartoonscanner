import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { ensureDemoReady } from '../utils/demo';
import { useWorkflow } from '../state/WorkflowContext';
import { useScanSession } from '../state/ScanSession';
import Button from '../components/Button';
import { HangtagCard } from '../components/PackArtwork';
import loginSceneUrl from '../assets/login-scene.png';
import planningGarmentsUrl from '../assets/planning-garments.png';
import scanningSceneUrl from '../assets/scanning-scene.png';
import labelsSceneUrl from '../assets/labels-scene.png';
import reportSceneUrl from '../assets/report-scene.png';

const DEMO_PAGES = [
  {
    step: 'Screen 0',
    title: 'Login',
    path: '/demo/login',
    desc: 'Split packing-studio login with hanging barcode tag, kraft carton, and folded olive baniyan.',
    img: loginSceneUrl,
    cta: 'Open Login Page',
  },
  {
    step: 'Screen 1',
    title: '1 Plan',
    path: '/demo/plan',
    desc: 'Select production plannings with warehouse carton backdrop & stacked cotton baniyan preview.',
    img: planningGarmentsUrl,
    cta: 'Open Plan Page',
  },
  {
    step: 'Screen 2–4',
    title: '2-4 Carton Scanning',
    path: '/demo/scan',
    desc: 'Scan outer carton, pack folded baniyan pieces, verify live CODE128 price hangtags & errors.',
    img: scanningSceneUrl,
    cta: 'Open Scanning Page',
  },
  {
    step: 'Screen 5',
    title: '5 Labels',
    path: '/demo/labels',
    desc: 'Browse packed cartons (CTN-10001, CTN-10002), preview sticker barcodes, or reprint labels.',
    img: labelsSceneUrl,
    cta: 'Open Labels Page',
  },
  {
    step: 'Screen 5B',
    title: 'Print Label',
    path: '/demo/label/CTN-10001',
    desc: 'Thermal 100×150 mm & 100×100 mm carton barcode label preview on kraft carton surface.',
    img: null,
    cta: 'Open Print Label Page',
  },
  {
    step: 'Screen 6',
    title: '6 Report',
    path: '/demo/report',
    desc: 'Packing completion metrics, stacked export carton summary, CSV download & print report.',
    img: reportSceneUrl,
    cta: 'Open Report Page',
  },
];

export default function Demo() {
  const navigate = useNavigate();
  const { setPlanning } = useWorkflow();
  const { begin, setSetup } = useScanSession();

  const resetAndGo = async (target: string) => {
    ensureDemoReady(true);
    begin('');
    setSetup({ pcsPlanned: 6 });
    const p = await api.getPlanning('202600001');
    setPlanning(p);
    navigate(target);
  };

  return (
    <div className="demo-hub">
      <section className="panel">
        <div className="screen-hero-heading">
          <div>
            <h1 className="panel-title">
              <span className="section-icon" aria-hidden="true">❖</span> Sample Demo Showcase
            </h1>
            <p className="subtitle">
              Every Carton Scanner screen is available below as its own separate interactive demo page with realistic baniyans, kraft cartons, and live barcodes.
            </p>
            <div className="actions" style={{ marginTop: 16 }}>
              <Button onClick={() => navigate('/demo/plan')}>
                <span aria-hidden="true">▶</span> Start Guided Workflow (1 Plan)
              </Button>
              <Button variant="secondary" onClick={() => resetAndGo('/demo/scan')}>
                Jump to Carton Scanning
              </Button>
            </div>
          </div>
          <img className="planning-artwork screen-hero-artwork" src={scanningSceneUrl} alt="" aria-hidden="true" />
        </div>

        <div className="panel-body">
          <div className="demo-hub-grid">
            {DEMO_PAGES.map((page) => (
              <article key={page.path} className="demo-screen-card">
                <div className="demo-screen-thumb">
                  <span className="chip chip-ok demo-step-badge">{page.step}</span>
                  {page.img ? (
                    <img src={page.img} alt={page.title + ' visual'} draggable={false} />
                  ) : (
                    <div className="demo-label-thumb">
                      <HangtagCard code="CTN-10001" itemNo="W54087" size="064" caption="100 × 150 mm Thermal" />
                    </div>
                  )}
                </div>
                <div className="demo-screen-body">
                  <h2>{page.title}</h2>
                  <p>{page.desc}</p>
                  <Link className="btn demo-card-btn" to={page.path}>
                    {page.cta} →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
