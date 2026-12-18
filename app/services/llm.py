from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv

load_dotenv()

llm = ChatGoogleGenerativeAI(
    model="gemini-3.5-flash-lite",
    temperature=0.1,
    max_retries=2
)


def test_gemini():

    response = llm.invoke(
        "Explain what a database connection timeout means "
        "in a production application in 3 sentences."
    )

    return response.content