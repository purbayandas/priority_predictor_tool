function TicketLookupTable({ matches }) {
  return (
    <section className="lookup-section">
      <div className="panel-header">
        <div>
          <p className="eyebrow">RAG lookup</p>
          <h2>Retrieved historical tickets</h2>
        </div>
        <span>{matches.length} matches</span>
      </div>

      <div className="ticket-table">
        <div className="ticket-row ticket-head">
          <span>Incident</span>
          <span>Description</span>
          <span>Service</span>
          <span>Priority</span>
          <span>Score</span>
          <span>SLA</span>
        </div>
        {matches.map((ticket) => (
          <div className="ticket-row" key={ticket.number}>
            <strong>{ticket.number}</strong>
            <span>{ticket.shortDescription}</span>
            <span>{ticket.service}</span>
            <span>{ticket.priority}</span>
            <span>{ticket.score.toFixed(2)}</span>
            <span>{ticket.slaBreached}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default TicketLookupTable;