import type { Weather } from '../core/model';

const WEATHER: Array<{ weather: Weather; label: string; range: string }> = [
  { weather: 'clear', label: 'Clear', range: '0-24' },
  { weather: 'breezy', label: 'Breezy', range: '25-44' },
  { weather: 'rain', label: 'Rain', range: '45-69' },
  { weather: 'storm', label: 'Storm', range: '70-100' },
];

export function WeatherLegend() {
  return (
    <div className="weather-legend" aria-label="Weather risk scale">
      {WEATHER.map((item) => (
        <span key={item.weather} className={`legend-item weather-${item.weather}`}>
          <span className="legend-swatch" aria-hidden="true" />
          {item.label} <small>{item.range}</small>
        </span>
      ))}
    </div>
  );
}
