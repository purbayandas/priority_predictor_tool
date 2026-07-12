const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "has",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
  "users",
  "user",
  "issue",
  "incident",
]);

const FIELD_ALIASES = {
  number: ["number", "incident", "incident number", "ticket", "ticket number"],
  shortDescription: ["short description", "description", "summary", "issue description"],
  service: ["service", "business service", "configuration item", "ci"],
  assignmentGroup: ["assignment group", "assigned group", "team"],
  priority: ["priority", "incident priority"],
  state: ["state", "status"],
  category: ["category"],
  subcategory: ["subcategory", "sub category"],
  opened: ["opened", "opened at", "created", "created at"],
  resolved: ["resolved", "resolved at", "closed", "closed at"],
  slaBreached: ["sla breached", "sla breach", "breached"],
};

export function parseIncidentCsv(csvText) {
  const records = parseCsv(csvText.trim());
  if (records.length < 2) {
    throw new Error("The CSV needs a header row and at least one incident row.");
  }

  const headers = records[0].map((header) => normalizeHeader(header));
  return records
    .slice(1)
    .filter((record) => record.some(Boolean))
    .map((record, index) => {
      const row = Object.fromEntries(headers.map((header, columnIndex) => [header, record[columnIndex] ?? ""]));
      return normalizeIncident(row, index);
    });
}

export function buildIncidentIndex(rows) {
  const documents = rows.map((row) => {
    const text = [
      row.shortDescription,
      row.service,
      row.assignmentGroup,
      row.category,
      row.subcategory,
      row.state,
      row.slaBreached === "Yes" ? "sla breached outage degraded urgent" : "",
    ].join(" ");
    const tokens = tokenize(text);
    return { ...row, tokens, vector: termFrequency(tokens) };
  });

  const documentFrequency = new Map();
  documents.forEach((document) => {
    new Set(document.tokens).forEach((token) => {
      documentFrequency.set(token, (documentFrequency.get(token) || 0) + 1);
    });
  });

  const idf = new Map();
  documentFrequency.forEach((count, token) => {
    idf.set(token, Math.log((documents.length + 1) / (count + 1)) + 1);
  });

  return {
    documents: documents.map((document) => ({
      ...document,
      weightedVector: weightVector(document.vector, idf),
    })),
    idf,
  };
}

export function analyzeIncident(description, index, options = {}) {
  const cleanDescription = description.trim();
  if (!cleanDescription || !index.documents.length) {
    return {
      predictedPriority: "",
      priorityLevel: "",
      confidence: 0,
      matches: [],
      nextSteps: ["Load a CSV and enter an issue description to calculate priority."],
    };
  }

  const queryTokens = tokenize(cleanDescription);
  const queryVector = weightVector(termFrequency(queryTokens), index.idf);
  const matches = index.documents
    .map((document) => ({
      ...document,
      score: cosineSimilarity(queryVector, document.weightedVector) + ruleBoost(cleanDescription, document),
    }))
    .filter((document) => document.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, options.topK || 8);

  const predictedPriority = inferPriority(cleanDescription, matches);
  return {
    predictedPriority: predictedPriority.label,
    priorityLevel: predictedPriority.level,
    confidence: predictedPriority.confidence,
    matches,
    nextSteps: buildNextSteps(cleanDescription, predictedPriority, matches),
  };
}

export function summarizeDataset(rows) {
  const priorities = countBy(rows, "priority");
  const assignmentGroups = countBy(rows, "assignmentGroup");
  const breached = rows.filter((row) => row.slaBreached.toLowerCase() === "yes").length;

  return {
    total: rows.length,
    mostCommonPriority: topEntry(priorities) || "n/a",
    topAssignmentGroup: topEntry(assignmentGroups) || "n/a",
    slaBreachRate: rows.length ? Math.round((breached / rows.length) * 100) : 0,
  };
}

function normalizeIncident(row, index) {
  return {
    id: String(index + 1),
    number: valueFor(row, "number") || `ROW-${index + 1}`,
    shortDescription: valueFor(row, "shortDescription"),
    service: valueFor(row, "service") || "Unknown",
    assignmentGroup: valueFor(row, "assignmentGroup") || "Unassigned",
    priority: valueFor(row, "priority") || "Unrated",
    state: valueFor(row, "state") || "Unknown",
    category: valueFor(row, "category") || "Uncategorized",
    subcategory: valueFor(row, "subcategory") || "",
    opened: valueFor(row, "opened"),
    resolved: valueFor(row, "resolved"),
    slaBreached: normalizeYesNo(valueFor(row, "slaBreached")),
  };
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const nextChar = text[index + 1];

    if (char === '"' && quoted && nextChar === '"') {
      field += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }
      row.push(field);
      rows.push(row.map((value) => value.trim()));
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  row.push(field);
  rows.push(row.map((value) => value.trim()));
  return rows.filter((record) => record.some((value) => value.length));
}

function valueFor(row, fieldName) {
  const aliases = FIELD_ALIASES[fieldName];
  const key = aliases.find((alias) => Object.hasOwn(row, normalizeHeader(alias)));
  return key ? row[normalizeHeader(key)] : "";
}

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((token) => token.replace(/^-|-$/g, ""))
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

function termFrequency(tokens) {
  const vector = new Map();
  tokens.forEach((token) => vector.set(token, (vector.get(token) || 0) + 1));
  const total = tokens.length || 1;
  vector.forEach((count, token) => vector.set(token, count / total));
  return vector;
}

function weightVector(vector, idf) {
  const weighted = new Map();
  vector.forEach((value, token) => weighted.set(token, value * (idf.get(token) || 1)));
  return weighted;
}

function cosineSimilarity(leftVector, rightVector) {
  let dotProduct = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;

  leftVector.forEach((value, token) => {
    dotProduct += value * (rightVector.get(token) || 0);
    leftMagnitude += value * value;
  });
  rightVector.forEach((value) => {
    rightMagnitude += value * value;
  });

  if (!leftMagnitude || !rightMagnitude) {
    return 0;
  }
  return dotProduct / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
}

function ruleBoost(description, document) {
  const lower = description.toLowerCase();
  let boost = 0;
  if (lower.includes(document.service.toLowerCase())) {
    boost += 0.08;
  }
  if (lower.includes("sla") && document.slaBreached === "Yes") {
    boost += 0.06;
  }
  if (/(down|unavailable|outage|critical|sev|production|unable|all users)/.test(lower)) {
    boost += priorityNumber(document.priority) <= 2 ? 0.1 : 0;
  }
  return boost;
}

function inferPriority(description, matches) {
  const urgentLevel = urgencyPriority(description);
  const weightedVotes = new Map();

  matches.forEach((match, index) => {
    const priority = match.priority || "Unrated";
    const rankWeight = 1 / (index + 1);
    weightedVotes.set(priority, (weightedVotes.get(priority) || 0) + match.score + rankWeight);
  });

  if (urgentLevel) {
    weightedVotes.set(urgentLevel, (weightedVotes.get(urgentLevel) || 0) + 1.5);
  }

  const sortedVotes = [...weightedVotes.entries()].sort((left, right) => right[1] - left[1]);
  const [label = "Unrated", topScore = 0] = sortedVotes[0] || [];
  const totalScore = sortedVotes.reduce((sum, [, score]) => sum + score, 0) || 1;

  return {
    label,
    level: priorityNumber(label) || "unknown",
    confidence: Math.min(0.98, topScore / totalScore),
  };
}

function urgencyPriority(description) {
  const lower = description.toLowerCase();
  if (/(major outage|all users|site down|production down|security breach|data loss)/.test(lower)) {
    return "1 - Critical";
  }
  if (/(unavailable|outage|unable to access|payment failure|login failure|sev2)/.test(lower)) {
    return "2 - High";
  }
  return "";
}

function buildNextSteps(description, priority, matches) {
  const topMatch = matches[0];
  const service = topMatch?.service || "affected service";
  const group = topMatch?.assignmentGroup || "resolver group";
  const steps = [
    `Route to ${group} and include the closest historical incident ${topMatch?.number || "from the lookup"}.`,
    `Validate impact, affected users, service health, and whether ${service} has an active outage or change window.`,
    "Attach logs, timestamps, screenshots, and recent deployment or change details before escalation.",
  ];

  if (priority.level === 1 || priority.level === 2) {
    steps.unshift("Start incident bridge, notify the service owner, and begin SLA clock monitoring immediately.");
  }

  if (/access|login|permission|password/i.test(description)) {
    steps.push("Check authentication, entitlements, identity provider status, and recent access changes.");
  } else if (/database|timeout|query|oracle|sql/i.test(description)) {
    steps.push("Review database availability, slow queries, connection pools, and recent schema or workload changes.");
  } else if (/network|vpn|latency|dns|packet/i.test(description)) {
    steps.push("Check network path, DNS, VPN, firewall changes, packet loss, and regional impact.");
  }

  return steps;
}

function countBy(rows, field) {
  return rows.reduce((counts, row) => {
    const value = row[field] || "Unknown";
    counts.set(value, (counts.get(value) || 0) + 1);
    return counts;
  }, new Map());
}

function topEntry(counts) {
  return [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0];
}

function priorityNumber(priority) {
  const match = String(priority).match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function normalizeHeader(value) {
  return String(value).trim().toLowerCase();
}

function normalizeYesNo(value) {
  return /^y(es)?$/i.test(value) ? "Yes" : "No";
}
