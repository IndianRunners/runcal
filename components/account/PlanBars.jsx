// Run km each week to race day, as bars. rows: weekPlan's weeks.
export default function PlanBars({ rows }) {
  const top = Math.max(...rows.map((r) => r.km));
  return (
    <div className="road-bars plan-bars" role="img" aria-label={`Run km each week for ${rows.length} weeks to race day`}>
      {rows.map((r, i) => (
        <span key={i} className="road-bar" data-phase={r.phase} data-now={i === 0 || undefined} title={`Week ${i + 1}: ${r.km} km, long run ${r.long} km (${r.phase})`}>
          <span className="stack" style={{ height: `${Math.max(4, (r.km / top) * 100)}%` }}><i style={{ height: '100%' }} /></span>
        </span>
      ))}
    </div>
  );
}
