import hashlib
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parents[1]
WORK_NOTES_PATH = ROOT_DIR / "servicenow_work_notes_api_response.json"


def load_env_file(path):
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        clean_line = line.strip()
        if not clean_line or clean_line.startswith("#") or "=" not in clean_line:
            continue
        key, value = clean_line.split("=", 1)
        os.environ[key.strip()] = value.strip().strip('"').strip("'")


load_env_file(ROOT_DIR / ".env")
os.environ["AWS_BEARER_TOKEN_BEDROCK"] = os.getenv("AWS_BEARER_TOKEN_BEDROCK", "")
PORT = int(os.getenv("API_PORT", "5000"))
MODEL_ID = os.getenv("BEDROCK_MODEL_ID", "amazon.nova-lite-v1:0")
AWS_REGION = os.getenv("AWS_REGION", "us-east-1")


def load_work_notes():
    with WORK_NOTES_PATH.open("r", encoding="utf-8-sig") as file:
        payload = json.load(file)
    notes_by_incident = {}
    for note in payload.get("result", []):
        incident = note.get("incident") or note.get("element_id") or {}
        number = incident.get("display_value") or note.get("u_context", {}).get("number")
        if number:
            notes_by_incident.setdefault(number, []).append(note)
    return notes_by_incident


WORK_NOTES_BY_INCIDENT = load_work_notes()


def token_diagnostics():
    token = os.getenv("AWS_BEARER_TOKEN_BEDROCK", "")
    fingerprint = hashlib.sha256(token.encode("utf-8")).hexdigest()[:12] if token else ""
    return {
        "envFile": str(ROOT_DIR / ".env"),
        "tokenLoaded": bool(token),
        "tokenLength": len(token),
        "tokenFingerprint": fingerprint,
        "region": AWS_REGION,
        "modelId": MODEL_ID,
    }


def make_bedrock_client():
    try:
        import boto3
        from botocore.config import Config
    except ImportError as error:
        raise RuntimeError("boto3 is required for Bedrock calls. Install it with: pip install -r requirements.txt") from error

    config = Config(
        connect_timeout=int(os.getenv("BEDROCK_CONNECT_TIMEOUT", "10")),
        read_timeout=int(os.getenv("BEDROCK_READ_TIMEOUT", "45")),
        retries={"max_attempts": 1},
    )
    return boto3.client("bedrock-runtime", region_name=AWS_REGION, config=config)


def build_prompt(issue_description, predicted_priority, rag_matches, service_now_notes):
    context = {
        "new_issue_description": issue_description,
        "rag_predicted_priority": predicted_priority,
        "rag_matches": rag_matches,
        "servicenow_work_notes_api_response": {
            "result": service_now_notes,
        },
    }
    return (
        "You are an experienced ServiceNow incident commander. "
        "Use the new issue description, retrieved RAG matches, and ServiceNow work_notes JSON records to recommend practical next steps.\n\n"
        "Return concise markdown with these sections only:\n"
        "1. Recommended priority\n"
        "2. Why this priority\n"
        "3. Immediate next steps\n"
        "4. Resolver group and evidence to attach\n"
        "5. Similar incidents used\n\n"
        f"Input JSON:\n{json.dumps(context, indent=2)}"
    )


def call_bedrock(prompt):
    client = make_bedrock_client()
    response = client.converse(
        modelId=MODEL_ID,
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "text": prompt,
                    }
                ],
            }
        ],
        inferenceConfig={
            "maxTokens": 1500,
            "temperature": 0.2,
        },
    )
    return response["output"]["message"]["content"][0]["text"]


class IncidentApiHandler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_cors_headers()
        self.end_headers()

    def do_GET(self):
        if self.path == "/api/health":
            self.send_json({"status": "ok", "workNotesIncidents": len(WORK_NOTES_BY_INCIDENT), **token_diagnostics()})
            return
        self.send_json({"error": "Not found"}, status=404)

    def do_POST(self):
        if self.path != "/api/next-steps":
            self.send_json({"error": "Not found"}, status=404)
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(content_length).decode("utf-8")
            payload = json.loads(body or "{}")

            issue_description = payload.get("issueDescription", "").strip()
            predicted_priority = payload.get("predictedPriority", "")
            incident_numbers = payload.get("incidentNumbers", [])
            rag_matches = payload.get("ragMatches", [])

            if not issue_description:
                self.send_json({"error": "issueDescription is required."}, status=400)
                return
            if not incident_numbers:
                self.send_json({"error": "At least one retrieved incident number is required."}, status=400)
                return

            service_now_notes = []
            for number in incident_numbers:
                service_now_notes.extend(WORK_NOTES_BY_INCIDENT.get(number, []))

            if not service_now_notes:
                self.send_json({"error": "No ServiceNow work notes found for the retrieved incidents."}, status=404)
                return

            prompt = build_prompt(issue_description, predicted_priority, rag_matches, service_now_notes)
            next_steps = call_bedrock(prompt)
            self.send_json(
                {
                    "nextSteps": next_steps,
                    "sourceIncidents": incident_numbers,
                    "workNoteCount": len(service_now_notes),
                    "modelId": MODEL_ID,
                }
            )
        except Exception as error:
            self.send_json({"error": str(error)}, status=500)

    def send_json(self, payload, status=200):
        response = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(response)))
        self.end_headers()
        self.wfile.write(response)

    def send_cors_headers(self):
        origin = self.headers.get("Origin")
        allowed_origins = {"http://localhost:3000", "http://127.0.0.1:3000"}
        self.send_header("Access-Control-Allow-Origin", origin if origin in allowed_origins else "http://localhost:3000")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def log_message(self, format, *args):
        print("%s - - [%s] %s" % (self.address_string(), self.log_date_time_string(), format % args))


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), IncidentApiHandler)
    print(f"Incident API server running at http://127.0.0.1:{PORT}", flush=True)
    print(f"Loaded work notes for {len(WORK_NOTES_BY_INCIDENT)} incidents", flush=True)
    server.serve_forever()