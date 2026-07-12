import { useEffect, useMemo, useState } from "react";
import { requestBedrockNextSteps } from "../services/incidentApi";
import {
  analyzeIncident,
  buildIncidentIndex,
  parseIncidentCsv,
  summarizeDataset,
} from "../utils/ragEngine";
import BedrockNextStepsPanel from "./BedrockNextStepsPanel";
import IssueInputPanel from "./IssueInputPanel";
import MetricsBand from "./MetricsBand";
import ResultPanel from "./ResultPanel";
import TicketLookupTable from "./TicketLookupTable";

const SAMPLE_CSV_URL = "/sample_servicenow_incidents_last_2_years.csv";

function IncidentTriageApp() {
  const [csvName, setCsvName] = useState("sample_servicenow_incidents_last_2_years.csv");
  const [rows, setRows] = useState([]);
  const [csvError, setCsvError] = useState("");
  const [issueDescription, setIssueDescription] = useState(
    "Application unavailable for SAP users. Login requests fail and business users cannot access the service."
  );
  const [topK, setTopK] = useState(8);
  const [bedrockResult, setBedrockResult] = useState(null);
  const [bedrockError, setBedrockError] = useState("");
  const [isLoadingNextSteps, setIsLoadingNextSteps] = useState(false);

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
        setBedrockResult(null);
      } catch (error) {
        setCsvError(error.message);
      }
    };
    reader.onerror = () => setCsvError("The CSV file could not be read.");
    reader.readAsText(file);
  }

  async function handleGenerateNextSteps() {
    setIsLoadingNextSteps(true);
    setBedrockError("");
    setBedrockResult(null);

    try {
      const payload = await requestBedrockNextSteps({
        issueDescription,
        matches: result.matches,
        predictedPriority: result.predictedPriority,
      });
      setBedrockResult(payload);
    } catch (error) {
      setBedrockError(error.message);
    } finally {
      setIsLoadingNextSteps(false);
    }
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
          <IssueInputPanel
            csvName={csvName}
            csvError={csvError}
            issueDescription={issueDescription}
            onIssueDescriptionChange={setIssueDescription}
            topK={topK}
            onTopKChange={setTopK}
          />
          <ResultPanel
            result={result}
            isLoadingNextSteps={isLoadingNextSteps}
            onGenerateNextSteps={handleGenerateNextSteps}
          />
        </section>

        <BedrockNextStepsPanel
          result={result}
          bedrockResult={bedrockResult}
          bedrockError={bedrockError}
          isLoadingNextSteps={isLoadingNextSteps}
        />

        <MetricsBand summary={datasetSummary} />
        <TicketLookupTable matches={result.matches} />
      </section>
    </main>
  );
}

export default IncidentTriageApp;