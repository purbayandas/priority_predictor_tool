import boto3
import os
from dotenv import load_dotenv

# Load .env
load_dotenv()

# Make the Bedrock API key available to boto3
os.environ["AWS_BEARER_TOKEN_BEDROCK"] = os.getenv("AWS_BEARER_TOKEN_BEDROCK")

client = boto3.client(
    "bedrock-runtime",
    region_name="us-east-1"
)

model_id = "amazon.nova-lite-v1:0"

with open("document.pdf", "rb") as f:
    pdf_bytes = f.read()

response = client.converse(
    modelId=model_id,
    messages=[
        {
            "role": "user",
            "content": [
                {
                    "document": {
                        "format": "pdf",
                        "name": "document",
                        "source": {
                            "bytes": pdf_bytes
                        }
                    }
                },
                {
                    "text": "Summarize this PDF in bullet points. Include the key findings and a short conclusion."
                }
            ]
        }
    ],
    inferenceConfig={
        "maxTokens": 1500,
        "temperature": 0.2
    }
)

summary = response["output"]["message"]["content"][0]["text"]
print(summary)