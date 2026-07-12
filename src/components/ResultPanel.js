function ResultPanel({ result, isLoadingNextSteps, onGenerateNextSteps }) {
  return (
    <aside className="result-panel priority-panel">
      <p className="eyebrow">Predicted priority</p>
      <div className={`priority-badge priority-${result.priorityLevel || "unknown"}`}>
        {result.predictedPriority || "Needs more context"}
      </div>
      <p className="confidence">{Math.round(result.confidence * 100)}% confidence from retrieved tickets</p>

      <button
        className="primary-action"
        type="button"
        disabled={isLoadingNextSteps || !result.matches.length}
        onClick={onGenerateNextSteps}
      >
        {isLoadingNextSteps ? "Asking Bedrock..." : "Generate Bedrock next steps"}
      </button>
    </aside>
  );
}

export default ResultPanel;