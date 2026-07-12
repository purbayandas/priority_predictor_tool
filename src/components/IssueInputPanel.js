function IssueInputPanel({
  csvName,
  csvError,
  issueDescription,
  onIssueDescriptionChange,
  topK,
  onTopKChange,
}) {
  return (
    <div className="input-panel">
      <div className="panel-header">
        <h2>Issue description</h2>
        <span>{csvName}</span>
      </div>
      <textarea
        value={issueDescription}
        onChange={(event) => onIssueDescriptionChange(event.target.value)}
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
            onChange={(event) => onTopKChange(Number(event.target.value))}
          />
        </label>
        <strong>{topK}</strong>
      </div>
      {csvError ? <p className="error-text">{csvError}</p> : null}
    </div>
  );
}

export default IssueInputPanel;