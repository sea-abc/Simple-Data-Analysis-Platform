from datetime import datetime, timezone
import uuid

from app.db.sqlite import SQLiteClient, json_dumps, json_loads
from app.models.session import MessageRecord, SessionSummary


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class SessionService:
    def __init__(self, client: SQLiteClient) -> None:
        self.client = client

    def list_sessions(self) -> list[SessionSummary]:
        rows = self.client.fetch_all(
            """
            SELECT id, title, preview, updated_at
            FROM sessions
            ORDER BY updated_at DESC
            """
        )
        return [self._to_session_summary(row) for row in rows]

    def create_session(self, title: str) -> SessionSummary:
        session_id = str(uuid.uuid4())
        now = utc_now().isoformat()
        self.client.execute(
            """
            INSERT INTO sessions (id, title, preview, updated_at)
            VALUES (?, ?, '', ?)
            """,
            (session_id, title, now),
        )
        row = self.client.fetch_one(
            "SELECT id, title, preview, updated_at FROM sessions WHERE id = ?",
            (session_id,),
        )
        assert row is not None
        return self._to_session_summary(row)

    def update_session_title(self, session_id: str, title: str) -> SessionSummary | None:
        if not self.get_session(session_id):
            return None
        now = utc_now().isoformat()
        self.client.execute(
            "UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?",
            (title, now, session_id),
        )
        row = self.client.fetch_one(
            "SELECT id, title, preview, updated_at FROM sessions WHERE id = ?",
            (session_id,),
        )
        assert row is not None
        return self._to_session_summary(row)

    def delete_session(self, session_id: str) -> bool:
        if not self.get_session(session_id):
            return False
        self.client.execute("DELETE FROM messages WHERE session_id = ?", (session_id,))
        self.client.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        return True

    def get_session(self, session_id: str) -> SessionSummary | None:
        row = self.client.fetch_one(
            "SELECT id, title, preview, updated_at FROM sessions WHERE id = ?",
            (session_id,),
        )
        if row is None:
            return None
        return self._to_session_summary(row)

    def list_messages(self, session_id: str) -> list[MessageRecord]:
        rows = self.client.fetch_all(
            """
            SELECT id, session_id, role, content, sql_text, query_result_json, chart_spec_json, created_at
            FROM messages
            WHERE session_id = ?
            ORDER BY created_at ASC
            """,
            (session_id,),
        )
        return [self._to_message_record(row) for row in rows]

    def add_message(
        self,
        session_id: str,
        role: str,
        content: str,
        sql: str | None = None,
        query_result: list[dict] | None = None,
        chart_spec: dict | None = None,
    ) -> MessageRecord:
        message_id = str(uuid.uuid4())
        now = utc_now().isoformat()
        self.client.execute(
            """
            INSERT INTO messages (id, session_id, role, content, sql_text, query_result_json, chart_spec_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                message_id,
                session_id,
                role,
                content,
                sql,
                json_dumps(query_result),
                json_dumps(chart_spec),
                now,
            ),
        )
        self.client.execute(
            "UPDATE sessions SET preview = ?, updated_at = ? WHERE id = ?",
            (content[:120], now, session_id),
        )
        row = self.client.fetch_one(
            """
            SELECT id, session_id, role, content, sql_text, query_result_json, chart_spec_json, created_at
            FROM messages WHERE id = ?
            """,
            (message_id,),
        )
        assert row is not None
        return self._to_message_record(row)

    def _to_session_summary(self, row) -> SessionSummary:
        return SessionSummary(
            id=row["id"],
            title=row["title"],
            preview=row["preview"],
            updated_at=datetime.fromisoformat(row["updated_at"]),
        )

    def _to_message_record(self, row) -> MessageRecord:
        return MessageRecord(
            id=row["id"],
            session_id=row["session_id"],
            role=row["role"],
            content=row["content"],
            sql=row["sql_text"],
            query_result=json_loads(row["query_result_json"]),
            chart_spec=json_loads(row["chart_spec_json"]),
            created_at=datetime.fromisoformat(row["created_at"]),
        )
