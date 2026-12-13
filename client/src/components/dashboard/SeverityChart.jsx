import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  prefersReducedMotion,
  SEVERITY_COLORS,
  SEVERITY_LABELS,
} from '../../utils/fixHelpers';

const SEVERITY_ORDER = ['low', 'medium', 'high'];

export default function SeverityChart({ data = [] }) {
  const countMap = new Map(
    (Array.isArray(data) ? data : []).map((item) => [item?.severity, Number(item?.count) || 0]),
  );

  const chartData = SEVERITY_ORDER.map((key) => ({
    key,
    label: SEVERITY_LABELS[key],
    count: countMap.get(key) ?? 0,
    color: SEVERITY_COLORS[key],
  }));

  const total = chartData.reduce((sum, item) => sum + item.count, 0);
  const summaryText = chartData.map((item) => `${item.label}: ${item.count}`).join(', ');
  const animate = !prefersReducedMotion();

  return (
    <section className="card chart-card" aria-labelledby="severity-chart-heading">
      <h2 id="severity-chart-heading" className="chart-title">
        Fixes by Severity
      </h2>

      {total === 0 ? (
        <div className="chart-empty">No fixes recorded yet by severity.</div>
      ) : (
        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                stroke="#94A3B8"
                tick={{ fill: '#94A3B8', fontSize: 12 }}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={70}
                stroke="#94A3B8"
                tick={{ fill: '#F8FAFC', fontSize: 12 }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(99, 102, 241, 0.1)' }}
                contentStyle={{
                  backgroundColor: '#0F172A',
                  borderColor: '#334155',
                  borderRadius: '8px',
                  color: '#F8FAFC',
                }}
              />
              <Bar dataKey="count" name="Fixes" radius={[0, 6, 6, 0]} isAnimationActive={animate}>
                {chartData.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="chart-legend">
        {chartData.map((item) => (
          <span key={item.key} className="chart-legend-item">
            <span className="chart-legend-dot" style={{ backgroundColor: item.color }} aria-hidden="true" />
            <span>{item.label}: {item.count}</span>
          </span>
        ))}
      </div>
      <p className="sr-only">Severity distribution: {summaryText}.</p>
    </section>
  );
}
