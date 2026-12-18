import { useNavigate, Link } from 'react-router-dom';
import { ArrowUpRight, ArrowDownRight, Code2, BarChart3, ShieldCheck, HelpCircle, Search, MessageSquare, Lock, Loader2, Database, FileSpreadsheet } from 'lucide-react';
import { Logo } from '../components/Logo';
import { useApp } from '../state';

const features = [
  { icon: MessageSquare, t: 'Plain-English questions', d: 'Ask like you would ask an analyst. No SQL, no dashboards to build.' },
  { icon: Code2, t: 'Every query is shown', d: 'See the exact SQL behind each answer, copy it, and step through what it does.' },
  { icon: BarChart3, t: 'Charts and tables', d: 'Interactive charts, KPI cards and a data table for every result.' },
  { icon: HelpCircle, t: 'Asks, never guesses', d: 'Unclear question? You get clickable clarifying options, not a made-up answer.' },
  { icon: Search, t: 'Finds the unusual', d: 'Spots odd months and outlier records using transparent statistical rules.' },
  { icon: ShieldCheck, t: 'Truthful by design', d: 'Numbers come from executed queries, and AI wording is verified against them.' },
];
const steps = [
  ['Upload a CSV', 'Drop in your file, or start with the built-in demo sales data.'],
  ['Ask a question', 'Type it in plain English. Follow-ups remember the conversation.'],
  ['A safe query is built', 'The AI writes a plan; trusted code turns it into read-only SQL.'],
  ['Get the answer', 'SQL, chart, table and a plain-language explanation, with caveats.'],
];
const layers = [
  ['Question screen', 'Delete or update requests, raw SQL and injection attempts are refused before any AI is called.'],
  ['Plan allow-list', 'The AI can only pick approved operations on real columns. It never writes SQL.'],
  ['SQL guard', 'Exactly one SELECT on the dataset. No semicolons, quotes, comments or write keywords.'],
  ['Engine lock', 'The database itself runs in query-only mode, so even a bug cannot change your data.'],
];

function HeroArt() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[560px] float" aria-hidden>
      <div className="absolute inset-[8%] rounded-full bg-accent-deep/25 blur-3xl" />
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="r1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" stopOpacity=".9" /><stop offset=".5" stopColor="#c1aaff" /><stop offset="1" stopColor="#4c2a85" stopOpacity=".2" /></linearGradient>
          <linearGradient id="r2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a98dfe" /><stop offset="1" stopColor="#26143d" stopOpacity=".1" /></linearGradient>
        </defs>
        <g className="ring-spin">
          {[0, 18, 36, 54, 72, 90, 108, 126, 144, 162].map((a, i) => (
            <ellipse key={a} cx="200" cy="200" rx="170" ry="64" fill="none" stroke={i % 2 ? 'url(#r2)' : 'url(#r1)'} strokeWidth={i % 2 ? 1.2 : 2} transform={`rotate(${a} 200 200)`} opacity={0.85} />
          ))}
        </g>
        <g className="ring-spin-rev">
          <circle cx="200" cy="200" r="190" fill="none" stroke="#624482" strokeWidth="1" strokeDasharray="2 10" />
          <circle cx="200" cy="200" r="120" fill="none" stroke="#a98dfe" strokeOpacity=".35" strokeWidth="1" />
        </g>
        <polyline points="70,250 130,215 180,235 235,160 290,185 340,120" fill="none" stroke="#6ee7b7" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity=".9" />
        <circle cx="340" cy="120" r="6" fill="#6ee7b7" />
      </svg>
    </div>
  );
}

const Section = ({ id, n, label, children, className = '' }: { id?: string; n: string; label: string; children: React.ReactNode; className?: string }) => (
  <section id={id} className={`scroll-mt-20 border-t border-line ${className}`}>
    <div className="mx-auto max-w-[1280px] px-6 py-20 sm:py-28 lg:px-10">
      <div className="eyebrow mb-5">{n} <span className="text-slate-500">/</span> {label}</div>
      {children}
    </div>
  </section>
);

export default function Landing() {
  const nav = useNavigate();
  const { loadDemo, datasetLoading, backendDown } = useApp();
  const tryDemo = async () => { if (await loadDemo()) nav('/app/analyst'); };
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line bg-ink/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-6 py-4 lg:px-10">
          <Link to="/" aria-label="InsightFlow AI home"><Logo /></Link>
          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-300 md:flex" aria-label="Sections">
            <a className="hover:text-white" href="#features">Features</a><a className="hover:text-white" href="#how">How it works</a><a className="hover:text-white" href="#security">Security</a>
          </nav>
          <Link to="/app" className="btn btn-ghost !py-2">Open app <ArrowUpRight size={15} /></Link>
        </div>
      </header>

      <section className="mx-auto grid max-w-[1280px] items-center gap-10 px-6 pb-20 pt-16 sm:pt-24 lg:grid-cols-[1.15fr_.85fr] lg:px-10">
        <div>
          <div className="eyebrow mb-7"><span className="dot" />Read-only data analyst agent</div>
          <h1 className="display text-[clamp(2.6rem,6.2vw,5.2rem)] text-white">Your Data.<br />Your Questions.<br /><span className="gradient-text">Instant Insights.</span></h1>
          <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">Upload a CSV and ask in plain English. InsightFlow builds a validated read-only query, shows you the exact SQL, and explains the result with a chart and a table. When a question is unclear, it asks instead of guessing.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <button className="btn btn-primary !px-6 !py-3.5" onClick={tryDemo} disabled={datasetLoading}>{datasetLoading ? <Loader2 className="animate-spin" size={16} /> : null}Try Demo <ArrowDownRight size={16} /></button>
            <button className="btn btn-ghost !px-6 !py-3.5" onClick={() => nav('/app/data')}>Upload Dataset</button>
          </div>
          {backendDown && <p className="mt-4 text-sm text-amber-300">The backend isn't reachable right now. Start the server (see README) and try again.</p>}
          <p className="eyebrow mt-10 !text-slate-500">Works with any CSV · up to 5 MB · your file is never modified</p>
        </div>
        <HeroArt />
      </section>

      <Section id="features" n="02" label="Features">
        <h2 className="display max-w-3xl text-[clamp(2.2rem,5vw,3.8rem)] text-white">Built to be trusted.</h2>
        <p className="mt-4 max-w-2xl text-muted">Everything you need from an analyst, with the receipts shown.</p>
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <div key={f.t} className={`card card-hover p-6 ${i === 1 ? 'card-featured' : ''}`}>
              <div className="mb-10 flex items-start justify-between"><f.icon className="text-accent" size={26} strokeWidth={1.5} /><span className="mono text-[11px] text-slate-500">0{i + 1}</span></div>
              <h3 className="text-xl font-medium text-white">{f.t}</h3><p className="mt-2 text-sm leading-relaxed text-muted">{f.d}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section id="how" n="03" label="How it works" className="bg-surface2">
        <div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr]">
          <h2 className="display text-[clamp(2.2rem,5vw,3.8rem)] text-white">From question<br />to answer.</h2>
          <ol className="border-t border-divider">
            {steps.map(([t, d], i) => (
              <li key={t} className="flex gap-6 border-b border-divider py-7">
                <span className="mono pt-1.5 text-xs text-accent-deep">0{i + 1}</span>
                <div><h3 className="text-2xl font-medium text-white">{t}</h3><p className="mt-1 text-muted">{d}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      <Section id="security" n="04" label="Security">
        <div className="flex items-end justify-between gap-6">
          <div><h2 className="display text-[clamp(2.2rem,5vw,3.8rem)] text-white">Read-only, four times over.</h2>
            <p className="mt-4 max-w-2xl text-muted">The agent can never add, change or delete your data. Each layer holds even if another fails.</p></div>
          <Lock className="hidden text-accent-deep sm:block" size={40} strokeWidth={1.2} aria-hidden />
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          {layers.map(([t, d], i) => (
            <div key={t} className="card card-hover p-7">
              <div className="mono mb-8 text-sm text-accent-deep">Layer 0{i + 1}</div>
              <h3 className="text-2xl font-medium text-white">{t}</h3><p className="mt-2 text-muted">{d}</p>
            </div>
          ))}
        </div>
      </Section>

      <section id="start" className="cta-bg scroll-mt-20 border-t border-line">
        <div className="mx-auto max-w-[1280px] px-6 py-24 sm:py-32 lg:px-10">
          <div className="eyebrow mb-5">05 <span className="text-slate-500">/</span> Get started</div>
          <h2 className="display max-w-4xl text-[clamp(2.4rem,6vw,4.6rem)] text-white">Ask your data something.</h2>
          <p className="mt-5 max-w-xl text-lg text-muted">Start with the demo sales dataset, or bring your own CSV.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <button className="btn btn-primary !px-6 !py-3.5" onClick={tryDemo} disabled={datasetLoading}><Database size={16} />Try Demo</button>
            <button className="btn btn-ghost !px-6 !py-3.5" onClick={() => nav('/app/data')}><FileSpreadsheet size={16} />Upload Dataset</button>
          </div>
          <p className="eyebrow mt-8 !text-slate-400"><span className="dot" />Demo data is synthetic and labelled everywhere</p>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-slate-400 lg:px-10">
          <Logo size={26} />
          <nav className="flex gap-6" aria-label="Footer"><Link className="hover:text-white" to="/app">Overview</Link><Link className="hover:text-white" to="/app/data">Data Sources</Link><Link className="hover:text-white" to="/app/analyst">AI Analyst</Link></nav>
          <span className="mono text-[11px] tracking-wider text-slate-500">BUILD TO SHIP · THEME 9</span>
        </div>
      </footer>
    </div>
  );
}
