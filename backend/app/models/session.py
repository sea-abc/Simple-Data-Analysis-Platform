from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


Role = Literal["user", "assistant"]


class SessionCreateRequest(BaseModel):
    title: str = Field(default="新建分析会话")


class SessionUpdateRequest(BaseModel):
    title: str


class SessionSummary(BaseModel):
    id: str
    title: str
    preview: str
    updated_at: datetime


class MessageRecord(BaseModel):
    id: str
    session_id: str
    role: Role
    content: str
    sql: str | None = None
    query_result: list[dict[str, Any]] | None = None
    chart_spec: dict[str, Any] | None = None
    created_at: datetime


class SessionDetail(BaseModel):
    session: SessionSummary
    messages: list[MessageRecord]


class ChatQueryRequest(BaseModel):
    session_id: str
    question: str


class ChatQueryResponse(BaseModel):
    task_id: str
    session_id: str
    answer_text: str = ""
    sql: str | None = None
    query_result: list[dict[str, Any]] = Field(default_factory=list)
    chart_spec: dict[str, Any] | None = None
    finish_reason: str = "in_progress"
    usage: dict[str, Any] | None = None
    tool_calls: list[dict[str, Any]] = Field(default_factory=list)
    events: list[dict[str, Any]] = Field(default_factory=list)
