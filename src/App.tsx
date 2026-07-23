import {
  ArrowRight,
  CloudSun,
  Database,
  DownloadSimple,
  FileText,
  GithubLogo,
  Info,
  Moon,
  ShieldCheck,
  Sun,
  UploadSimple,
  Warning,
} from '@phosphor-icons/react';
import { useEffect, useMemo, useState, type ChangeEvent, type PropsWithChildren } from 'react';

import { readBrowserFixture, readBrowserLockfile } from './adapters/browser';
import { parseFixtureMetadata } from './adapters/fixture';
import { analyzeSnapshot } from './core/analyze';
import { createCycloneDxSbom, createUpgradePlan } from './core/export';
import type { EcosystemAnalysis, EcosystemSnapshot, MetadataMap, Weather } from './core/model';
import { parseLockfile } from './core/parse';
import { BUNDLED_SCENARIOS, bundledScenario, type BundledScenario } from './data/scenarios';
import { WeatherLegend } from './ui/WeatherLegend';
import { WeatherMap } from './ui/WeatherMap';

const ANALYSIS_CLOCK = new Date('2026-07-23T00:00:00.000Z');

interface WorkspaceData {
  snapshot: EcosystemSnapshot;
  metadata: MetadataMap;
  sourceLabel: string;
  scenarioId: BundledScenario['id'] | null;
}

type WorkspaceStatus =
  | { type: 'ready'; message: string }
  | { type: 'loading'; message: string }
  | { type: 'error'; message: string };

type Theme = 'light' | 'dark';

function initialWorkspace(): WorkspaceData {
  const scenario = bundledScenario('healthy');
  return {
    snapshot: parseLockfile(scenario.lockfileName, scenario.lockfileContent),
    metadata: parseBundledMetadata(scenario),
    sourceLabel: scenario.label,
    scenarioId: scenario.id,
  };
}

function parseBundledMetadata(scenario: BundledScenario): MetadataMap {
  return parseFixtureMetadata(scenario.metadataContent);
}

function weatherName(weather: Weather): string {
  return {
    clear: 'Clear',
    breezy: 'Breezy',
    rain: 'Rain',
    storm: 'Storm',
  }[weather];
}

function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not observed';
  return new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function safeFileStem(value: string): string {
  return value
    .replace(/\.(json|ya?ml|txt|in)$/i, '')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function downloadJson(fileName: string, value: unknown): void {
  const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function Card({ children, className = '' }: PropsWithChildren<{ className?: string }>) {
  return <section className={`panel ${className}`}>{children}</section>;
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function initialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem('dependency-weather-theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function selectedPackage(analysis: EcosystemAnalysis, selectedId: string) {
  return (
    analysis.nodes.find((node) => node.id === selectedId) ??
    analysis.nodes.find((node) => node.id === analysis.rootId) ??
    analysis.nodes[0]
  );
}

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceData>(initialWorkspace);
  const [selectedId, setSelectedId] = useState(() => initialWorkspace().snapshot.rootId);
  const [status, setStatus] = useState<WorkspaceStatus>({
    type: 'ready',
    message: 'Healthy harbor loaded from the bundled offline fixture.',
  });
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [exportMessage, setExportMessage] = useState('');

  const analysis = useMemo(
    () => analyzeSnapshot(workspace.snapshot, workspace.metadata, { now: ANALYSIS_CLOCK }),
    [workspace],
  );
  const upgradePlan = useMemo(() => createUpgradePlan(analysis), [analysis]);
  const selected = selectedPackage(analysis, selectedId);
  const fileStem = safeFileStem(workspace.snapshot.sourceFile) || 'dependency-weather';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('dependency-weather-theme', theme);
  }, [theme]);

  const selectScenario = (id: BundledScenario['id']) => {
    setStatus({ type: 'loading', message: 'Loading the bundled scenario.' });
    try {
      const scenario = bundledScenario(id);
      const next: WorkspaceData = {
        snapshot: parseLockfile(scenario.lockfileName, scenario.lockfileContent),
        metadata: parseBundledMetadata(scenario),
        sourceLabel: scenario.label,
        scenarioId: scenario.id,
      };
      setWorkspace(next);
      setSelectedId(next.snapshot.rootId);
      setExportMessage('');
      setStatus({
        type: 'ready',
        message: `${scenario.label} loaded from the bundled offline fixture.`,
      });
    } catch (error) {
      setStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'The scenario could not be loaded.',
      });
    }
  };

  const loadLockfile = async (file: File) => {
    setStatus({ type: 'loading', message: `Reading ${file.name}.` });
    try {
      const snapshot = await readBrowserLockfile(file);
      setWorkspace({
        snapshot,
        metadata: {},
        sourceLabel: file.name,
        scenarioId: null,
      });
      setSelectedId(snapshot.rootId);
      setExportMessage('');
      setStatus({
        type: 'ready',
        message: `${file.name} analyzed locally. Add fixture metadata to improve confidence.`,
      });
    } catch (error) {
      setStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'The lockfile could not be read.',
      });
    }
  };

  const loadMetadata = async (file: File) => {
    setStatus({ type: 'loading', message: `Reading ${file.name}.` });
    try {
      const metadata = await readBrowserFixture(file);
      setWorkspace((current) => ({
        ...current,
        metadata,
        sourceLabel: `${current.sourceLabel} + ${file.name}`,
        scenarioId: null,
      }));
      setExportMessage('');
      setStatus({
        type: 'ready',
        message: `${file.name} applied locally. Scores now include the supplied observations.`,
      });
    } catch (error) {
      setStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'The metadata could not be read.',
      });
    }
  };

  const handleLockfile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void loadLockfile(file);
  };

  const handleMetadata = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void loadMetadata(file);
  };

  const exportAnalysis = () => {
    downloadJson(`${fileStem}-analysis.json`, analysis);
    setExportMessage('Analysis JSON downloaded.');
  };

  const exportSbom = () => {
    downloadJson(`${fileStem}-sbom.cdx.json`, createCycloneDxSbom(analysis));
    setExportMessage('CycloneDX SBOM downloaded.');
  };

  const exportPlan = () => {
    downloadJson(`${fileStem}-upgrade-plan.json`, upgradePlan);
    setExportMessage('Upgrade plan downloaded.');
  };

  return (
    <>
      <a className="skip-link" href="#analyzer">
        Skip to analyzer
      </a>

      <header className="site-header">
        <a className="brand" href="#top" aria-label="Dependency Weather Map home">
          <CloudSun size={26} weight="duotone" aria-hidden="true" />
          <span>Dependency Weather Map</span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="#analyzer">Analyzer</a>
          <a href="#paths">Paths</a>
          <a href="#formula">Formula</a>
          <a
            href="https://github.com/KanadeK/dependency-weather-map"
            target="_blank"
            rel="noreferrer"
          >
            <GithubLogo size={18} aria-hidden="true" />
            GitHub
          </a>
        </nav>
        <button
          className="icon-button"
          type="button"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label={`Use ${theme === 'dark' ? 'light' : 'dark'} theme`}
        >
          {theme === 'dark' ? (
            <Sun size={19} aria-hidden="true" />
          ) : (
            <Moon size={19} aria-hidden="true" />
          )}
        </button>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div>
            <p className="eyebrow">Local-first dependency intelligence</p>
            <h1 id="hero-title">See the change before it reaches production.</h1>
            <p className="hero-copy">
              Inspect release pressure, maintenance signals, and dependency paths without sending a
              lockfile anywhere.
            </p>
          </div>
          <div className={`hero-condition weather-${analysis.summary.weather}`}>
            <CloudSun size={52} weight="duotone" aria-hidden="true" />
            <div>
              <span>Current ecosystem condition</span>
              <strong>{weatherName(analysis.summary.weather)}</strong>
              <small>{analysis.summary.overallRisk.toFixed(1)} risk index</small>
            </div>
          </div>
        </section>

        <section className="metrics-band" aria-label="Analysis summary">
          <Metric
            label="Packages"
            value={String(analysis.summary.packageCount)}
            detail={`${analysis.summary.directDependencyCount} direct`}
          />
          <Metric
            label="Overall risk"
            value={analysis.summary.overallRisk.toFixed(1)}
            detail="0 is calm, 100 is severe"
          />
          <Metric
            label="Confidence"
            value={`${analysis.summary.averageConfidence.toFixed(0)}%`}
            detail="Based on available metadata"
          />
          <Metric
            label="Recommended actions"
            value={String(upgradePlan.summary.actionCount)}
            detail={`${upgradePlan.summary.majorUpgradeCount} major changes`}
          />
        </section>

        <div className="analyzer-grid" id="analyzer">
          <Card className="controls-panel">
            <div className="panel-heading">
              <Database size={22} weight="duotone" aria-hidden="true" />
              <div>
                <h2>Input</h2>
                <p>Choose a fixture or keep your files in this browser.</p>
              </div>
            </div>

            <fieldset className="scenario-list">
              <legend>Offline scenarios</legend>
              {BUNDLED_SCENARIOS.map((scenario) => (
                <button
                  key={scenario.id}
                  type="button"
                  className={
                    workspace.scenarioId === scenario.id ? 'scenario is-active' : 'scenario'
                  }
                  onClick={() => selectScenario(scenario.id)}
                  aria-pressed={workspace.scenarioId === scenario.id}
                >
                  <strong>{scenario.label}</strong>
                  <span>{scenario.description}</span>
                </button>
              ))}
            </fieldset>

            <div className="upload-group">
              <span className="control-label">Your files</span>
              <label className="file-button">
                <UploadSimple size={18} aria-hidden="true" />
                Open lockfile
                <input type="file" accept=".json,.yaml,.yml,.txt,.in" onChange={handleLockfile} />
              </label>
              <label className="file-button secondary">
                <FileText size={18} aria-hidden="true" />
                Add fixture metadata
                <input type="file" accept=".json" onChange={handleMetadata} />
              </label>
              <p className="helper">
                Supports package-lock.json, pnpm-lock.yaml, requirements.txt, and requirements.in.
              </p>
            </div>

            <div
              className={`status-message status-${status.type}`}
              role={status.type === 'error' ? 'alert' : 'status'}
              aria-label="Workspace status"
            >
              {status.type === 'error' ? (
                <Warning size={18} aria-hidden="true" />
              ) : (
                <Info size={18} aria-hidden="true" />
              )}
              <span>{status.message}</span>
            </div>

            <div className="privacy-note">
              <ShieldCheck size={19} weight="duotone" aria-hidden="true" />
              <p>
                Browser analysis makes no network request. Optional registry enrichment is available
                from the CLI.
              </p>
            </div>
          </Card>

          <Card className="map-panel">
            <div className="map-heading">
              <div>
                <p className="source-label">{workspace.sourceLabel}</p>
                <h2>Dependency weather</h2>
              </div>
              <WeatherLegend />
            </div>
            <WeatherMap
              analysis={analysis}
              selectedId={selected?.id ?? analysis.rootId}
              onSelect={setSelectedId}
            />
            <p className="map-caption">
              Node size reflects upstream criticality. Select a node to inspect its evidence and
              strongest path.
            </p>
          </Card>

          <Card className="inspector-panel">
            <div className="panel-heading">
              <CloudSun size={22} weight="duotone" aria-hidden="true" />
              <div>
                <h2>Inspector</h2>
                <p>Evidence for the selected package.</p>
              </div>
            </div>

            {selected ? (
              <>
                <div className={`selected-package weather-${selected.score.weather}`}>
                  <span>{selected.kind === 'root' ? 'Project root' : selected.kind}</span>
                  <h3>{selected.name}</h3>
                  <p>{selected.version ?? 'Version not resolved'}</p>
                  <strong>{weatherName(selected.score.weather)}</strong>
                </div>

                <dl className="signal-grid">
                  <div>
                    <dt>Own risk</dt>
                    <dd>{selected.score.ownRisk.toFixed(1)}</dd>
                  </div>
                  <div>
                    <dt>Exposure</dt>
                    <dd>{selected.score.exposureRisk.toFixed(1)}</dd>
                  </div>
                  <div>
                    <dt>Criticality</dt>
                    <dd>{selected.criticality.toFixed(1)}</dd>
                  </div>
                  <div>
                    <dt>Confidence</dt>
                    <dd>{selected.score.confidence.toFixed(0)}%</dd>
                  </div>
                </dl>

                <div className="metadata-summary">
                  <div>
                    <span>Latest observed</span>
                    <strong>{selected.metadata?.latestVersion ?? 'No metadata'}</strong>
                  </div>
                  <div>
                    <span>Last activity</span>
                    <strong>{formatDate(selected.metadata?.lastActivityAt)}</strong>
                  </div>
                </div>

                <div className="factor-list">
                  <h3>Score contributions</h3>
                  {selected.score.factors
                    .filter((factor) => factor.contribution > 0 || selected.kind === 'root')
                    .sort((left, right) => right.contribution - left.contribution)
                    .slice(0, 5)
                    .map((factor) => (
                      <div className="factor" key={factor.key}>
                        <div>
                          <strong>{factor.label}</strong>
                          <span>{factor.explanation}</span>
                        </div>
                        <output>{factor.contribution.toFixed(1)}</output>
                      </div>
                    ))}
                  {selected.score.missingData.length > 0 ? (
                    <p className="missing-data">
                      Missing inputs: {selected.score.missingData.join(', ')}
                    </p>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="empty-state">
                <Info size={28} aria-hidden="true" />
                <p>Select a graph node to inspect its signals.</p>
              </div>
            )}

            <p className="ethics-note">
              These are project-level technical signals. They do not rate individual maintainers.
            </p>
          </Card>
        </div>

        <section className="lower-grid" id="paths">
          <Card className="paths-panel">
            <div className="section-heading">
              <p className="eyebrow">Propagation</p>
              <h2>Paths worth reviewing first</h2>
              <p>Ranked by package risk and how broadly each dependency affects the project.</p>
            </div>
            <div className="path-list">
              {analysis.criticalPaths.slice(0, 4).map((path) => (
                <button
                  type="button"
                  key={path.targetId}
                  onClick={() => setSelectedId(path.targetId)}
                  className={selectedId === path.targetId ? 'path-row is-active' : 'path-row'}
                >
                  <span
                    className={`path-weather weather-${analysis.nodes.find((node) => node.id === path.targetId)?.score.weather ?? 'clear'}`}
                  >
                    {path.propagatedRisk.toFixed(1)}
                  </span>
                  <span className="path-content">
                    <strong>{path.packageNames.join(' › ')}</strong>
                    <small>{path.reason}</small>
                  </span>
                  <ArrowRight size={19} aria-hidden="true" />
                </button>
              ))}
              {analysis.criticalPaths.length === 0 ? (
                <div className="empty-state">
                  <ShieldCheck size={28} aria-hidden="true" />
                  <p>No dependency paths need review in this dataset.</p>
                </div>
              ) : null}
            </div>
          </Card>

          <Card className="export-panel">
            <div className="section-heading">
              <p className="eyebrow">Portable output</p>
              <h2>Take the evidence with you</h2>
              <p>Every artifact is generated from the analysis currently shown above.</p>
            </div>
            <div className="export-actions">
              <button type="button" onClick={exportAnalysis}>
                <DownloadSimple size={19} aria-hidden="true" />
                Analysis JSON
              </button>
              <button type="button" onClick={exportSbom}>
                <DownloadSimple size={19} aria-hidden="true" />
                CycloneDX SBOM
              </button>
              <button type="button" onClick={exportPlan}>
                <DownloadSimple size={19} aria-hidden="true" />
                Upgrade plan
              </button>
            </div>
            <p className="export-status" role="status">
              {exportMessage || 'Downloads stay on this device.'}
            </p>
          </Card>
        </section>

        <section className="formula-section" id="formula" aria-labelledby="formula-title">
          <div className="section-heading">
            <p className="eyebrow">Open scoring model</p>
            <h2 id="formula-title">The forecast is explainable.</h2>
            <p>
              Inputs are normalized to 0-100. Missing metadata raises uncertainty instead of
              silently becoming a zero-risk signal.
            </p>
          </div>
          <dl className="formula-grid">
            <div>
              <dt>Activity</dt>
              <dd>{analysis.formulas.activity}</dd>
            </div>
            <div>
              <dt>Package risk</dt>
              <dd>{analysis.formulas.ownRisk}</dd>
            </div>
            <div>
              <dt>Path exposure</dt>
              <dd>{analysis.formulas.exposureRisk}</dd>
            </div>
            <div>
              <dt>Ecosystem risk</dt>
              <dd>{analysis.formulas.ecosystemRisk}</dd>
            </div>
          </dl>
        </section>
      </main>

      <footer>
        <div>
          <CloudSun size={22} weight="duotone" aria-hidden="true" />
          <strong>Dependency Weather Map</strong>
        </div>
        <p>Open source under MIT. Browser analysis is local by default.</p>
      </footer>
    </>
  );
}
