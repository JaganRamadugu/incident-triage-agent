from app.services.llm import test_gemini

response = test_gemini()

print("\nGemini Response:\n")

if isinstance(response, list):
    for item in response:
        if item.get("type") == "text":
            print(item["text"])
else:
    print(response)