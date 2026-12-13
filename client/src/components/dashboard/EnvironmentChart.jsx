import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  ENVIRONMENT_COLORS,
  ENVIRONMENT_LABELS,
  prefersReducedMotion,
} from '../../utils/fixHelpers';

const ENVIRONMENT_ORDER = ['dev', 'staging', 'prod'];

export default function EnvironmentChart({ data = [] }) {
  const countMap = new Map(
    (Array.isArray(data) ? data : []).map((item) => [item?.environment, Number(item?.count) || 0]),
  );

  const chartData = ENVIRONMENT_ORDER.map((key) => ({
    key,
    label: ENVIRONMENT_LABELS[key],
    count: countMap.get(key) ?? 0,
    color: ENVIRONMENT_COLORS[key],
  }));

  const total = chartData.reduce((sum, item) => sum + item.count, 0);
  const nonZeroData = chartData.filter((item) => item.count > 0);
  const animate = !prefersReducedMotion();

  const summaryText = chartData.map((item) => `${item.label}: ${item.count}`).join(', ');

  return (
    <section className="card chart-card" aria-labelledby="environment-chart-heading">
      <h2 id="environment-chart-heading" className="chart-title">
        Fixes by Environment
      </h2>

      {total === 0 ? (
        <div className="chart-empty">No fixes recorded yet by environment.</div>
      ) : (
        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={nonZeroData}
                dataKey="count"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={78}
                paddingAngle={3}
                isAnimationActive={animate}
              >
                {nonZeroData.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0F172A',
                  borderColor: '#334155',
                  borderRadius: '8px',
                  color: '#F8FAFC',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="chart-legend">
        {chartData.map((item) => {
          const share = total > 0 ? Math.round((item.count / total) * 100) : 0;
          return (
            <span key={item.key} className="chart-legend-item">
              <span className="chart-legend-dot" style={{ backgroundColor: item.color }} aria-hidden="true" />
              <span>
                {item.label}: {item.count} ({share}%)
              </span>
            </span>
          );
        })}
      </div>
      <p className="sr-only">Environment distribution: {summaryText}.</p>
    </section>
  );
}
