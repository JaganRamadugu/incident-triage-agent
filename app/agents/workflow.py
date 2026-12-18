from langgraph.graph import StateGraph, START, END

from app.agents.state import IncidentState

from app.agents.nodes import (
    analyze_incident,
    extract_signals,
    create_investigation_plan
)


def build_investigation_graph():

    builder = StateGraph(IncidentState)

    # Register nodes
    builder.add_node(
        "analyze_incident",
        analyze_incident
    )

    builder.add_node(
        "extract_signals",
        extract_signals
    )

    builder.add_node(
        "create_investigation_plan",
        create_investigation_plan
    )

    # Define workflow
    builder.add_edge(START, "analyze_incident")

    builder.add_edge(
        "analyze_incident",
        "extract_signals"
    )

    builder.add_edge(
        "extract_signals",
        "create_investigation_plan"
    )

    builder.add_edge(
        "create_investigation_plan",
        END
    )

    return builder.compile()


incident_graph = build_investigation_graph()