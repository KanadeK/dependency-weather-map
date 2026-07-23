import type { EcosystemAnalysis, Weather } from '../core/model';
import type { UpgradePlan } from '../core/export';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function weatherLabel(weather: Weather): string {
  return {
    clear: 'Clear',
    breezy: 'Breezy',
    rain: 'Rain',
    storm: 'Storm',
  }[weather];
}

function formatNumber(value: number): string {
  return value.toFixed(1);
}

export function renderHtmlReport(analysis: EcosystemAnalysis, upgradePlan: UpgradePlan): string {
  const packages = analysis.nodes
    .filter((node) => node.id !== analysis.rootId)
    .sort(
      (left, right) =>
        right.score.exposureRisk - left.score.exposureRisk || left.name.localeCompare(right.name),
    );
  const rows = packages
    .map(
      (node) => `
        <tr>
          <td><strong>${escapeHtml(node.name)}</strong><small>${escapeHtml(node.version ?? 'unknown')}</small></td>
          <td><span class="weather weather-${node.score.weather}">${weatherLabel(node.score.weather)}</span></td>
          <td>${formatNumber(node.score.ownRisk)}</td>
          <td>${formatNumber(node.score.exposureRisk)}</td>
          <td>${formatNumber(node.criticality)}</td>
          <td>${formatNumber(node.score.confidence)}%</td>
        </tr>`,
    )
    .join('');
  const paths = analysis.criticalPaths
    .slice(0, 6)
    .map(
      (path) => `
        <li>
          <strong>${escapeHtml(path.packageNames.join(' > '))}</strong>
          <span>${formatNumber(path.propagatedRisk)} propagated risk</span>
          <p>${escapeHtml(path.reason)}</p>
        </li>`,
    )
    .join('');
  const actions = upgradePlan.items
    .slice(0, 8)
    .map(
      (item) => `
        <li>
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.changeType)} · priority ${formatNumber(item.priority)}</span>
          <p>${escapeHtml(item.reasons[0] ?? 'Review the package evidence.')}</p>
        </li>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Dependency Weather Report</title>
  <style>
    :root { color-scheme: dark; font-family: "Segoe UI", system-ui, sans-serif; color: #edf7f4; background: #071119; }
    * { box-sizing: border-box; }
    body { max-width: 1120px; margin: 0 auto; padding: 48px 24px 80px; }
    h1 { max-width: 13ch; margin: 8px 0 16px; font-size: clamp(42px, 8vw, 76px); letter-spacing: -.06em; line-height: .96; }
    h2 { margin-top: 56px; font-size: 26px; letter-spacing: -.035em; }
    p { color: #b3c6c5; line-height: 1.55; }
    .eyebrow { color: #5ee2bd; font-size: 12px; font-weight: 800; letter-spacing: .13em; text-transform: uppercase; }
    .summary { display: grid; grid-template-columns: repeat(4, 1fr); margin: 36px 0; border: 1px solid #29404a; border-radius: 14px; overflow: hidden; }
    .metric { padding: 18px; background: #10212b; }
    .metric + .metric { border-left: 1px solid #29404a; }
    .metric span, td small { display: block; color: #829999; font-size: 12px; }
    .metric strong { display: block; margin-top: 5px; font-size: 28px; }
    table { width: 100%; border-collapse: collapse; background: #10212b; border: 1px solid #29404a; border-radius: 14px; overflow: hidden; }
    th, td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #29404a; }
    th { color: #829999; font-size: 11px; text-transform: uppercase; letter-spacing: .08em; }
    td { font-size: 14px; }
    .weather { font-weight: 750; }
    .weather-clear { color: #5ee2bd; } .weather-breezy { color: #75b7ff; }
    .weather-rain { color: #f2b766; } .weather-storm { color: #ff716a; }
    .split { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
    ol { margin: 0; padding: 0; list-style: none; }
    li { padding: 14px 0; border-bottom: 1px solid #29404a; }
    li span { display: block; margin-top: 4px; color: #5ee2bd; font-size: 12px; text-transform: capitalize; }
    li p { margin: 7px 0 0; font-size: 13px; }
    footer { margin-top: 64px; padding-top: 20px; color: #829999; border-top: 1px solid #29404a; font-size: 12px; }
    @media (max-width: 720px) {
      .summary { grid-template-columns: 1fr 1fr; }
      .metric + .metric { border-left: 0; }
      .split { grid-template-columns: 1fr; }
      table { display: block; overflow-x: auto; }
    }
  </style>
</head>
<body>
  <header>
    <p class="eyebrow">Dependency Weather Map</p>
    <h1>${weatherLabel(analysis.summary.weather)} conditions</h1>
    <p>Generated from ${escapeHtml(analysis.sourceFile)} at ${escapeHtml(analysis.generatedAt)}. Scores describe project-level technical signals, not individual maintainers.</p>
  </header>
  <section class="summary" aria-label="Analysis summary">
    <div class="metric"><span>Overall risk</span><strong>${formatNumber(analysis.summary.overallRisk)}</strong></div>
    <div class="metric"><span>Packages</span><strong>${analysis.summary.packageCount}</strong></div>
    <div class="metric"><span>Confidence</span><strong>${formatNumber(analysis.summary.averageConfidence)}%</strong></div>
    <div class="metric"><span>Actions</span><strong>${upgradePlan.summary.actionCount}</strong></div>
  </section>
  <section>
    <h2>Package observations</h2>
    <table>
      <thead><tr><th>Package</th><th>Weather</th><th>Own risk</th><th>Exposure</th><th>Criticality</th><th>Confidence</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </section>
  <div class="split">
    <section>
      <h2>Critical paths</h2>
      <ol>${paths || '<li><p>No dependency paths require review.</p></li>'}</ol>
    </section>
    <section>
      <h2>Upgrade plan</h2>
      <ol>${actions || '<li><p>No upgrade actions were generated.</p></li>'}</ol>
    </section>
  </div>
  <footer>
    Formula: ${escapeHtml(analysis.formulas.ecosystemRisk)}. See analysis.json for every factor and missing-data field.
  </footer>
</body>
</html>
`;
}
