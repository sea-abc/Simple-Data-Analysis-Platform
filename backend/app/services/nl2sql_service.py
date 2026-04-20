from __future__ import annotations

import json
import re
import sqlite3
import time
from typing import Any

from langchain.agents import create_agent
from langchain_core.messages import AIMessage, ToolMessage
from langchain_core.tools import StructuredTool
from langchain_community.agent_toolkits import SQLDatabaseToolkit
from langchain_community.utilities import SQLDatabase
from pydantic import BaseModel, Field

from app.core.config import Settings
from app.services.chart_service import ChartService
from app.services.memory_service import MemoryService


BLOCKED_SQL_PATTERN = re.compile(
    r"\b(insert|update|delete|drop|alter|create|replace|truncate|attach|detach|pragma)\b",
    re.IGNORECASE,
)


class QueryToolInput(BaseModel):
    query: str = Field(description="A detailed and correct SQL query.")


class NL2SQLService:
    def __init__(
        self,
        settings: Settings,
        model: Any,
        chart_service: ChartService,
        memory_service: MemoryService,
    ) -> None:
        self.settings = settings
        self.model = model
        self.chart_service = chart_service
        self.memory_service = memory_service
        self.database = SQLDatabase.from_uri(f"sqlite:///{settings.analytics_sqlite_path}")

    def process_question(
        self,
        question: str,
        history: list[Any],
    ) -> dict[str, Any]:
        context = self.memory_service.build_context(history)
        effective_question = question if not context else f"{context}\n\n当前问题：{question}"

        tools = self._build_tools()
        agent = create_agent(
            model=self.model,
            tools=tools,
            system_prompt=self._build_system_prompt(),
        )

        state = agent.invoke({"messages": [{"role": "user", "content": effective_question}]})
        return self._parse_agent_state(question=question, messages=state["messages"])

    def _build_tools(self) -> list[Any]:
        toolkit = SQLDatabaseToolkit(db=self.database, llm=self.model)
        toolkit_tools = toolkit.get_tools()
        list_tables_tool = next(tool for tool in toolkit_tools if tool.name == "sql_db_list_tables")
        schema_tool = next(tool for tool in toolkit_tools if tool.name == "sql_db_schema")
        checker_tool = next(tool for tool in toolkit_tools if tool.name == "sql_db_query_checker")

        safe_query_tool = StructuredTool.from_function(
            func=self._safe_query_tool,
            name="sql_db_query",
            description=(
                "Input to this tool is a detailed and correct SQL query, output is a result from "
                "the database. Only read-only SELECT queries are allowed."
            ),
            args_schema=QueryToolInput,
            return_direct=False,
        )
        return [list_tables_tool, schema_tool, checker_tool, safe_query_tool]

    def _build_system_prompt(self) -> str:
        return f"""
You are an agent designed to interact with a SQLite database.
Always inspect available tables first, then inspect schema, then generate SQL.
Always use sql_db_query_checker before sql_db_query.
Only use read-only SELECT queries.
Never generate DDL or DML.
Keep result size below {self.settings.query_row_limit} rows.
When enough information is available, provide the final answer in concise Chinese.
"""

    def _safe_query_tool(self, query: str) -> str:
        validated_sql = self._validate_sql(query)
        rows = self._execute_query(validated_sql)
        return json.dumps(rows, ensure_ascii=False)

    def _validate_sql(self, query: str) -> str:
        normalized = query.strip().rstrip(";")
        lowered = normalized.lower()
        if ";" in normalized:
            raise ValueError("Only a single SQL statement is allowed.")
        if BLOCKED_SQL_PATTERN.search(normalized):
            raise ValueError("Only read-only SELECT queries are allowed.")
        if not (lowered.startswith("select") or lowered.startswith("with")):
            raise ValueError("SQL must start with SELECT or WITH.")
        if "limit" not in lowered:
            normalized = f"{normalized} LIMIT {self.settings.query_row_limit}"
        return normalized

    def _execute_query(self, query: str) -> list[dict[str, Any]]:
        started_at = time.monotonic()
        connection = sqlite3.connect(self.settings.analytics_sqlite_path)
        connection.row_factory = sqlite3.Row

        def progress_handler() -> int:
            elapsed = time.monotonic() - started_at
            if elapsed > self.settings.query_timeout_seconds:
                return 1
            return 0

        try:
            connection.set_progress_handler(progress_handler, 1000)
            cursor = connection.execute(query)
            rows = [dict(row) for row in cursor.fetchmany(self.settings.query_row_limit)]
            return rows
        except sqlite3.OperationalError as exc:
            if "interrupted" in str(exc).lower():
                raise TimeoutError("SQL execution timed out.") from exc
            raise
        finally:
            connection.close()

    def _parse_agent_state(
        self,
        question: str,
        messages: list[Any],
    ) -> dict[str, Any]:
        events: list[dict[str, Any]] = []
        latest_sql = None
        latest_tool_calls: list[dict[str, Any]] = []
        latest_query_result: list[dict[str, Any]] = []
        finish_reason = "stop"
        usage: dict[str, Any] = {"input_tokens": 0, "output_tokens": 0, "total_tokens": 0}
        final_answer = ""

        for message in messages:
            if isinstance(message, AIMessage):
                if message.usage_metadata:
                    usage["input_tokens"] += message.usage_metadata.get("input_tokens", 0)
                    usage["output_tokens"] += message.usage_metadata.get("output_tokens", 0)
                    usage["total_tokens"] += message.usage_metadata.get("total_tokens", 0)

                if message.tool_calls:
                    latest_tool_calls = message.tool_calls
                    for tool_call in message.tool_calls:
                        if tool_call["name"] == "sql_db_query_checker":
                            latest_sql = tool_call["args"]["query"]
                            events.append({"type": "sql_generated", "sql": latest_sql})
                else:
                    finish_reason = message.response_metadata.get("finish_reason", finish_reason)
                    final_answer = message.content
                    events.append({"type": "final_answer", "content": final_answer})

            if isinstance(message, ToolMessage):
                if message.name == "sql_db_list_tables":
                    tables = [item.strip() for item in message.content.split(",") if item.strip()]
                    events.append({"type": "schema_selected", "tables": tables})
                elif message.name == "sql_db_schema":
                    events.append({"type": "schema_selected", "schema_text": message.content})
                elif message.name == "sql_db_query_checker":
                    events.append({"type": "sql_checked", "sql": message.content})
                elif message.name == "sql_db_query":
                    latest_query_result = json.loads(message.content)
                    events.append(
                        {
                            "type": "query_result",
                            "rows": latest_query_result,
                            "raw": message.content,
                        }
                    )

        chart_spec = self.chart_service.build_chart_spec(question=question, rows=latest_query_result)
        if chart_spec:
            events.append({"type": "chart_spec", "chart_spec": chart_spec})

        return {
            "answer_text": final_answer,
            "sql": latest_sql,
            "query_result": latest_query_result,
            "chart_spec": chart_spec,
            "finish_reason": finish_reason,
            "usage": usage,
            "tool_calls": latest_tool_calls,
            "events": events,
            "raw_model_payload": [self._serialize_message(message) for message in messages],
        }

    def _serialize_message(self, message: Any) -> dict[str, Any]:
        return {
            "type": getattr(message, "type", type(message).__name__),
            "content": getattr(message, "content", ""),
            "name": getattr(message, "name", None),
            "tool_calls": getattr(message, "tool_calls", []),
            "response_metadata": getattr(message, "response_metadata", {}),
        }
