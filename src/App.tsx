import { APP_VERSION } from './core/version';

export function App() {
  return (
    <main className="project-shell" id="main-content">
      <p className="eyebrow">Dependency intelligence · local first</p>
      <h1>Dependency Weather Map</h1>
      <p>
        An explainable weather map for dependency activity, release pressure, maintenance risk, and
        breaking changes.
      </p>
      <p className="build-note">
        Domain engine and interactive map are being assembled in v{APP_VERSION}.
      </p>
    </main>
  );
}
