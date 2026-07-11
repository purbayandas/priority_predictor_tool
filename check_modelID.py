import boto3
import os
from dotenv import load_dotenv

# Load .env
load_dotenv()

# Make the Bedrock API key available to boto3
os.environ["AWS_BEARER_TOKEN_BEDROCK"] = os.getenv("AWS_BEARER_TOKEN_BEDROCK")


client = boto3.client("bedrock", region_name="us-east-1")

response = client.list_foundation_models()

for model in response["modelSummaries"]:
    print(model["modelId"])