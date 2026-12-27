from langgraph.graph import StateGraph, START, END

from app.agents.state import IncidentState

from app.agents.nodes import (
    analyze_incident,
    extract_signals,
    github_investigation_node,
    create_investigation_plan,
    gemini_reasoning_node,
)


def build_investigation_graph():
    builder = StateGraph(IncidentState)

    builder.add_node("analyze_incident", analyze_incident)
    builder.add_node("extract_signals", extract_signals)
    builder.add_node("github_investigation", github_investigation_node)
    builder.add_node("gemini_reasoning", gemini_reasoning_node)
    builder.add_node("create_investigation_plan", create_investigation_plan)

    builder.add_edge(START, "analyze_incident")

    builder.add_edge(
        "analyze_incident",
        "extract_signals"
    )

    builder.add_edge(
        "extract_signals",
        "github_investigation"
    )

    builder.add_edge(
        "github_investigation",
        "gemini_reasoning"
    )

    builder.add_edge(
        "gemini_reasoning",
        "create_investigation_plan"
    )

    builder.add_edge(
        "create_investigation_plan",
        END
    )
    return builder.compile()


incident_graph = build_investigation_graph()