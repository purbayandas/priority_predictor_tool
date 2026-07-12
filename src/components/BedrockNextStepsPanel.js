function BedrockNextStepsPanel({ result, bedrockResult, bedrockError, isLoadingNextSteps }) {
  const fallbackSteps = result.nextSteps.join("\n");
  const responseText = bedrockResult?.nextSteps || fallbackSteps;
  const title = bedrockResult ? "Bedrock next steps" : "Suggested next steps";

  return (
    <section className="bedrock-panel">
      <div className="panel-header bedrock-header">
        <div>
          <p className="eyebrow">LLM recommendation</p>
          <h2>{title}</h2>
        </div>
        {bedrockResult?.sourceIncidents?.length ? (
          <span>{bedrockResult.workNoteCount} work notes used</span>
        ) : null}
      </div>

      {isLoadingNextSteps ? (
        <div className="loading-state">
          <span className="loading-dot" />
          <p>Asking Bedrock to analyze the retrieved incident work notes...</p>
        </div>
      ) : null}

      {bedrockError ? <p className="error-text bedrock-error">{bedrockError}</p> : null}

      <div className="llm-response bedrock-response">
        {formatResponseLines(responseText).map((line) => (
          <div className={line.kind === "heading" ? "response-heading" : "step"} key={line.text}>
            {line.kind === "heading" ? null : <span />}
            <p>{line.text}</p>
          </div>
        ))}
      </div>

      {bedrockResult?.sourceIncidents?.length ? (
        <p className="source-note">
          Used retrieved incidents: {bedrockResult.sourceIncidents.join(", ")}
        </p>
      ) : null}
    </section>
  );
}

function formatResponseLines(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const cleaned = line
        .replace(/^#{1,4}\s*/, "")
        .replace(/^[-*]\s*/, "")
        .replace(/^\d+\.\s*/, "")
        .replace(/\*\*/g, "");
      const isHeading = /^#{1,4}\s/.test(line) || /^\*\*[^*]+\*\*$/.test(line);
      return {
        kind: isHeading ? "heading" : "item",
        text: cleaned,
      };
    });
}

export default BedrockNextStepsPanel;