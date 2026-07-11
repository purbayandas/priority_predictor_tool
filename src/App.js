import { useEffect, useMemo, useState } from "react";
import {
  analyzeIncident,
  buildIncidentIndex,
  parseIncidentCsv,
  summarizeDataset,
} from "./ragEngine";

const SAMPLE_CSV_URL = "/sample_servicenow_incidents_last_2_years.csv";

function App() {
  const [csvName, setCsvName] = useState("sample_servicenow_incidents_last_2_years.csv");
  const [rows, setRows] = useState([]);
  const [csvError, setCsvError] = useState("");
  const [issueDescription, setIssueDescription] = useState(
    "Application unavailable for SAP users. Login requests fail and business users cannot access the service."
  );
  const [topK, setTopK] = useState(8);

  useEffect(() => {
    fetch(SAMPLE_CSV_URL)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Sample CSV could not be loaded.");
        }
        return response.text();
      })
      .then((text) => {
        setRows(parseIncidentCsv(text));
        setCsvError("");
      })
      .catch((error) => setCsvError(error.message));
  }, []);

  const incidentIndex = useMemo(() => buildIncidentIndex(rows), [rows]);
  const datasetSummary = useMemo(() => summarizeDataset(rows), [rows]);
  const result = useMemo(
    () => analyzeIncident(issueDescription, incidentIndex, { topK }),
    [issueDescription, incidentIndex, topK]
  );

  function handleCsvUpload(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsedRows = parseIncidentCsv(String(reader.result));
        setRows(parsedRows);
        setCsvName(file.name);
        setCsvError("");
      } catch (error) {
        setCsvError(error.message);
      }
    };
    reader.onerror = () => setCsvError("The CSV file could not be read.");
    reader.readAsText(file);
  }

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Incident RAG triage</p>
            <h1>Priority predictor</h1>
          </div>
          <label className="file-picker">
            <span>Load CSV</span>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} />
          </label>
        </header>

        <section className="triage-grid">
          <div className="input-panel">
            <div className="panel-header">
              <h2>Issue description</h2>
              <span>{csvName}</span>
            </div>
            <textarea
              value={issueDescription}
              onChange={(event) => setIssueDescription(event.target.value)}
              placeholder="Paste the new incident description here..."
            />
            <div className="controls-row">
              <label>
                Similar tickets
                <input
                  type="range"
                  min="3"
                  max="15"
                  value={topK}
                  onChange={(event) => setTopK(Number(event.target.value))}
                />
              </label>
              <strong>{topK}</strong>
            </div>
            {csvError ? <p className="error-text">{csvError}</p> : null}
          </div>

          <aside className="result-panel">
            <p className="eyebrow">Predicted priority</p>
            <div className={`priority-badge priority-${result.priorityLevel || "unknown"}`}>
              {result.predictedPriority || "Needs more context"}
            </div>
            <p className="confidence">{Math.round(result.confidence * 100)}% confidence from retrieved tickets</p>
            <div className="next-steps">
              <h2>Next steps</h2>
              {result.nextSteps.map((step) => (
                <div className="step" key={step}>
                  <span />
                  <p>{step}</p>
                </div>
              ))}
            </div>
          </aside>
        </section>

        <section className="metrics-band">
          <Metric label="Tickets analyzed" value={datasetSummary.total} />
          <Metric label="Most common priority" value={datasetSummary.mostCommonPriority} />
          <Metric label="SLA breach rate" value={`${datasetSummary.slaBreachRate}%`} />
          <Metric label="Top assignment group" value={datasetSummary.topAssignmentGroup} />
        </section>

        <section className="lookup-section">
          <div className="panel-header">
            <div>
              <p className="eyebrow">RAG lookup</p>
              <h2>Retrieved historical tickets</h2>
            </div>
            <span>{result.matches.length} matches</span>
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
            {result.matches.map((ticket) => (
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
      </section>
    </main>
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

export default App;