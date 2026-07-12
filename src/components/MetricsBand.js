function MetricsBand({ summary }) {
  return (
    <section className="metrics-band">
      <Metric label="Tickets analyzed" value={summary.total} />
      <Metric label="Most common priority" value={summary.mostCommonPriority} />
      <Metric label="SLA breach rate" value={`${summary.slaBreachRate}%`} />
      <Metric label="Top assignment group" value={summary.topAssignmentGroup} />
    </section>
  );
}

function Metric({ label, value }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default MetricsBand;