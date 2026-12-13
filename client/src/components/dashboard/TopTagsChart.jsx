import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { prefersReducedMotion } from '../../utils/fixHelpers';

function formatTagTick(tag) {
  if (typeof tag !== 'string') return '';
  return tag.length > 14 ? `${tag.slice(0, 12)}...` : tag;
}

export default function TopTagsChart({ data = [] }) {
  const chartData = (Array.isArray(data) ? data : [])
    .filter((item) => typeof item?.tag === 'string' && item.tag.trim())
    .slice(0, 5)
    .map((item) => ({
      tag: item.tag,
      count: Number(item.count) || 0,
    }));

  const animate = !prefersReducedMotion();
  const summaryText =
    chartData.length > 0
      ? chartData.map((item) => `${item.tag}: ${item.count}`).join(', ')
      : 'No tags recorded';

  return (
    <section className="card chart-card" aria-labelledby="top-tags-chart-heading">
      <h2 id="top-tags-chart-heading" className="chart-title">
        Top Tags
      </h2>

      {chartData.length === 0 ? (
        <div className="chart-empty">No tags recorded yet.</div>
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
                dataKey="tag"
                width={96}
                tickFormatter={formatTagTick}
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
              <Bar
                dataKey="count"
                name="Fixes"
                fill="#6366F1"
                radius={[0, 6, 6, 0]}
                isAnimationActive={animate}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {chartData.length > 0 && (
        <div className="tag-list">
          {chartData.map((item) => (
            <span key={item.tag} className="tag-chip">
              {item.tag} ({item.count})
            </span>
          ))}
        </div>
      )}
      <p className="sr-only">Top tags: {summaryText}.</p>
    </section>
  );
}
