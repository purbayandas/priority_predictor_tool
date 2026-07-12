const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || (process.env.NODE_ENV === "development" ? "http://127.0.0.1:5000" : "");
const NEXT_STEPS_TIMEOUT_MS = 60000;

export async function requestBedrockNextSteps({ issueDescription, matches, predictedPriority }) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), NEXT_STEPS_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/api/next-steps`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        issueDescription,
        predictedPriority,
        incidentNumbers: matches.map((match) => match.number),
        ragMatches: matches.map((match) => ({
          number: match.number,
          shortDescription: match.shortDescription,
          service: match.service,
          assignmentGroup: match.assignmentGroup,
          priority: match.priority,
          score: match.score,
          slaBreached: match.slaBreached,
        })),
      }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error || "Bedrock next-step request failed.");
    }
    return payload;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("Bedrock request timed out after 60 seconds. Check the API terminal and try again.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}