import json
import os
import sqlite3
from pathlib import Path
from typing import Any

from langchain.agents import create_agent
from langchain_core.messages import BaseMessage, message_to_dict
from langchain_openai import ChatOpenAI
from langchain_community.agent_toolkits import SQLDatabaseToolkit
from langchain_community.utilities import SQLDatabase


DASHSCOPE_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1"
MODEL_NAME = "qwen3-max"
DB_PATH = Path("/root/autodl-tmp/数据分析平台/backend/data/nl2sql_demo.db")


def pretty_print(title: str, payload: Any) -> None:
    print(f"\n{'=' * 24} {title} {'=' * 24}")
    print(json.dumps(payload, ensure_ascii=False, indent=2, default=str))


def serialize_message(message: BaseMessage) -> dict[str, Any]:
    payload = message_to_dict(message)
    payload["python_type"] = type(message).__name__
    payload["content"] = message.content
    payload["additional_kwargs"] = getattr(message, "additional_kwargs", {})
    payload["response_metadata"] = getattr(message, "response_metadata", {})
    payload["usage_metadata"] = getattr(message, "usage_metadata", None)
    payload["tool_calls"] = getattr(message, "tool_calls", [])
    payload["invalid_tool_calls"] = getattr(message, "invalid_tool_calls", [])
    payload["tool_call_chunks"] = getattr(message, "tool_call_chunks", [])
    payload["id"] = getattr(message, "id", None)
    return payload


def serialize_tool(tool: Any) -> dict[str, Any]:
    args_schema = None
    if getattr(tool, "args_schema", None) is not None:
        args_schema = tool.args_schema.model_json_schema()

    return {
        "name": tool.name,
        "description": tool.description,
        "args_schema": args_schema,
        "return_direct": getattr(tool, "return_direct", False),
        "response_format": getattr(tool, "response_format", None),
    }


def build_model() -> ChatOpenAI:
    api_key = os.getenv("DASHSCOPE_API_KEY")
    if not api_key:
        raise RuntimeError("DASHSCOPE_API_KEY is required to run this test.")

    return ChatOpenAI(
        model=MODEL_NAME,
        api_key=api_key,
        base_url=DASHSCOPE_BASE_URL,
        temperature=0,
        stream_usage=True,
    )


def build_demo_database() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists():
        DB_PATH.unlink()

    conn = sqlite3.connect(DB_PATH)
    try:
        conn.executescript(
            """
            CREATE TABLE sales_records (
                id INTEGER PRIMARY KEY,
                region TEXT NOT NULL,
                quarter TEXT NOT NULL,
                revenue INTEGER NOT NULL,
                cost INTEGER NOT NULL
            );

            INSERT INTO sales_records (region, quarter, revenue, cost) VALUES
                ('华东', '2024Q4', 182, 95),
                ('华南', '2024Q4', 156, 88),
                ('华北', '2024Q4', 121, 70),
                ('西南', '2024Q4', 77, 43),
                ('华东', '2025Q1', 205, 102),
                ('华南', '2025Q1', 164, 92);

            CREATE TABLE customer_retention (
                id INTEGER PRIMARY KEY,
                week TEXT NOT NULL,
                retention_rate REAL NOT NULL
            );

            INSERT INTO customer_retention (week, retention_rate) VALUES
                ('第1周', 88.0),
                ('第2周', 76.0),
                ('第3周', 71.0),
                ('第4周', 67.0);
            """
        )
        conn.commit()
    finally:
        conn.close()


def build_sql_database() -> SQLDatabase:
    return SQLDatabase.from_uri(f"sqlite:///{DB_PATH}")


def test_database_wrapper(db: SQLDatabase) -> None:
    pretty_print(
        "sql_database_wrapper",
        {
            "dialect": db.dialect,
            "usable_tables": list(db.get_usable_table_names()),
            "table_info_sales_records": db.get_table_info(["sales_records"]),
            "sample_query_result": db.run(
                "SELECT region, revenue FROM sales_records ORDER BY revenue DESC LIMIT 3;"
            ),
        },
    )


def test_sql_toolkit(model: ChatOpenAI, db: SQLDatabase) -> list[Any]:
    toolkit = SQLDatabaseToolkit(db=db, llm=model)
    tools = toolkit.get_tools()
    pretty_print("sql_toolkit_tools", [serialize_tool(tool) for tool in tools])

    named_tools = {tool.name: tool for tool in tools}
    pretty_print(
        "sql_toolkit_direct_invocations",
        {
            "sql_db_list_tables_input": "",
            "sql_db_list_tables_output": named_tools["sql_db_list_tables"].invoke(""),
            "sql_db_schema_input": {"table_names": "sales_records"},
            "sql_db_schema_output": named_tools["sql_db_schema"].invoke(
                {"table_names": "sales_records"}
            ),
            "sql_db_query_checker_input": {
                "query": "SELECT region, revenue FROM sales_records ORDER BY revenue DESC LIMIT 2;"
            },
            "sql_db_query_checker_output": named_tools["sql_db_query_checker"].invoke(
                {"query": "SELECT region, revenue FROM sales_records ORDER BY revenue DESC LIMIT 2;"}
            ),
            "sql_db_query_input": {
                "query": "SELECT region, revenue FROM sales_records ORDER BY revenue DESC LIMIT 2;"
            },
            "sql_db_query_output": named_tools["sql_db_query"].invoke(
                {"query": "SELECT region, revenue FROM sales_records ORDER BY revenue DESC LIMIT 2;"}
            ),
        },
    )

    return tools


def test_sql_agent(model: ChatOpenAI, tools: list[Any]) -> None:
    system_prompt = """
You are an agent designed to interact with a SQLite database.
Always inspect available tables first, then inspect schema, then produce SQL.
Before executing SQL, always use the query checker tool.
Never perform INSERT, UPDATE, DELETE, DROP, ALTER, or any non-SELECT query.
Return a final concise Chinese answer after you have the SQL result.
"""
    agent = create_agent(model=model, tools=tools, system_prompt=system_prompt)

    question = "请找出 revenue 最高的两个区域，并给出 revenue 数值。"
    stream_events = []
    for step in agent.stream(
        {"messages": [{"role": "user", "content": question}]},
        stream_mode="values",
    ):
        step_messages = step.get("messages", [])
        stream_events.append([serialize_message(message) for message in step_messages])

    pretty_print(
        "sql_agent_stream_values",
        {
            "input_payload": {"messages": [{"role": "user", "content": question}]},
            "stream_events": stream_events,
        },
    )

    final_state = agent.invoke(
        {"messages": [{"role": "user", "content": "2025Q1 华东和华南的 revenue 分别是多少？"}]}
    )
    pretty_print(
        "sql_agent_invoke_output",
        {
            "keys": list(final_state.keys()),
            "messages": [serialize_message(message) for message in final_state["messages"]],
        },
    )


def main() -> None:
    build_demo_database()
    model = build_model()
    db = build_sql_database()

    pretty_print(
        "test_config",
        {
            "model": MODEL_NAME,
            "base_url": DASHSCOPE_BASE_URL,
            "database": str(DB_PATH),
            "notes": [
                "This script tests SQLDatabase, SQLDatabaseToolkit, and create_agent.",
                "It is intended to inspect actual input/output parameter formats for NL2SQL components.",
            ],
        },
    )

    test_database_wrapper(db)
    tools = test_sql_toolkit(model, db)
    test_sql_agent(model, tools)


if __name__ == "__main__":
    main()
