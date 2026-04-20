import json
import os
from typing import Any

from langchain_core.messages import BaseMessage, message_to_dict
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI


DASHSCOPE_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1"
MODEL_NAME = "qwen3-max"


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


@tool
def get_sales_report(region: str, metric: str) -> str:
    """Get a mock sales report for a region and metric."""
    return f"Mock report for region={region}, metric={metric}"


def test_basic_invoke(model: ChatOpenAI) -> None:
    response = model.invoke(
        [
            ("system", "You are a concise assistant."),
            ("human", "请用一句话说明 qwen3-max 在这个测试中的用途。"),
        ]
    )
    pretty_print("basic_invoke_message", serialize_message(response))


def test_stream_text(model: ChatOpenAI) -> None:
    chunks = []
    for chunk in model.stream(
        [
            ("system", "You are a concise assistant."),
            ("human", "请流式输出一句中文短句，描述当前正在测试 LangChain 与 qwen3-max 的连通性。"),
        ]
    ):
        chunks.append(serialize_message(chunk))

    pretty_print("stream_text_chunks", chunks)


def test_tool_call(model: ChatOpenAI) -> None:
    model_with_tools = model.bind_tools([get_sales_report])
    response = model_with_tools.invoke(
        [
            (
                "system",
                "You are a tool-calling assistant. You must call exactly one tool when the user asks for structured business data.",
            ),
            (
                "human",
                "请调用 get_sales_report 工具，region 使用 华东，metric 使用 营收。先不要自己总结结果。",
            ),
        ]
    )
    pretty_print("tool_call_message", serialize_message(response))


def test_stream_tool_call(model: ChatOpenAI) -> None:
    model_with_tools = model.bind_tools([get_sales_report])
    chunks = []
    for chunk in model_with_tools.stream(
        [
            (
                "system",
                "You are a tool-calling assistant. You must call exactly one tool when the user asks for structured business data.",
            ),
            (
                "human",
                "请调用 get_sales_report 工具，region 使用 华南，metric 使用 留存率。不要输出自然语言说明。",
            ),
        ]
    ):
        chunks.append(serialize_message(chunk))

    pretty_print("stream_tool_call_chunks", chunks)


def main() -> None:
    model = build_model()
    pretty_print(
        "test_config",
        {
            "model": MODEL_NAME,
            "base_url": DASHSCOPE_BASE_URL,
            "langchain_class": "langchain_openai.ChatOpenAI",
            "notes": [
                "This script tests invoke, stream, tool calling, and stream+tool calling.",
                "The API key is read from DASHSCOPE_API_KEY at runtime and is not written to disk.",
            ],
        },
    )

    test_basic_invoke(model)
    test_stream_text(model)
    test_tool_call(model)
    test_stream_tool_call(model)


if __name__ == "__main__":
    main()
