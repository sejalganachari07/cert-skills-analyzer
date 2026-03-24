"""Quick connection test for Azure OpenAI and PDF extraction."""
import asyncio
import json
from services.document_parser import fetch_pdf_markdown
from utils.config import get_settings

async def test_pdf():
    print("\n--- PDF Extraction ---")
    url = "https://d1.awsstatic.com/training-and-certification/docs-sysops-associate/AWS-Certified-SysOps-Administrator-Associate_Exam-Guide.pdf"
    result = await fetch_pdf_markdown(url)
    if result:
        print(f"OK — extracted {len(result)} chars")
        print("Preview:", result[:300])
    else:
        print("FAILED — empty result")

def test_openai():
    print("\n--- Azure OpenAI ---")
    from openai import AzureOpenAI
    settings = get_settings()
    print(f"Endpoint : {settings.azure_openai_endpoint}")
    print(f"Deployment: {settings.azure_openai_deployment}")
    print(f"API Ver  : {settings.azure_openai_api_version}")
    try:
        client = AzureOpenAI(
            azure_endpoint=settings.azure_openai_endpoint,
            api_key=settings.azure_openai_api_key,
            api_version=settings.azure_openai_api_version,
        )
        response = client.chat.completions.create(
            model=settings.azure_openai_deployment,
            messages=[{"role": "user", "content": "Reply with valid JSON: {\"ok\": true}"}],
            response_format={"type": "json_object"},
            temperature=0.1,
            max_tokens=20,
        )
        print("OK —", response.choices[0].message.content)
    except Exception as e:
        print(f"FAILED — {type(e).__name__}: {e}")

if __name__ == "__main__":
    test_openai()
    asyncio.run(test_pdf())
