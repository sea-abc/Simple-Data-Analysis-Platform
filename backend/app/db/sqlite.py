from contextlib import contextmanager
import json
from pathlib import Path
import sqlite3
from typing import Any, Iterator


class SQLiteClient:
    """Lightweight SQLite wrapper kept intentionally small for Phase 1."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path

    def initialize(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.db_path) as connection:
            connection.execute("PRAGMA journal_mode=WAL;")
            connection.row_factory = sqlite3.Row

    @contextmanager
    def get_connection(self) -> Iterator[sqlite3.Connection]:
        connection = sqlite3.connect(self.db_path)
        connection.row_factory = sqlite3.Row
        try:
            yield connection
        finally:
            connection.close()

    def healthcheck(self) -> bool:
        with self.get_connection() as connection:
            row = connection.execute("SELECT 1").fetchone()
        return bool(row and row[0] == 1)

    def execute(self, query: str, params: tuple[Any, ...] = ()) -> None:
        with self.get_connection() as connection:
            connection.execute(query, params)
            connection.commit()

    def executemany(self, query: str, params: list[tuple[Any, ...]]) -> None:
        with self.get_connection() as connection:
            connection.executemany(query, params)
            connection.commit()

    def fetch_all(
        self,
        query: str,
        params: tuple[Any, ...] = (),
    ) -> list[sqlite3.Row]:
        with self.get_connection() as connection:
            rows = connection.execute(query, params).fetchall()
        return rows

    def fetch_one(
        self,
        query: str,
        params: tuple[Any, ...] = (),
    ) -> sqlite3.Row | None:
        with self.get_connection() as connection:
            row = connection.execute(query, params).fetchone()
        return row


def json_dumps(value: Any) -> str | None:
    if value is None:
        return None
    return json.dumps(value, ensure_ascii=False)


def json_loads(value: str | None) -> Any:
    if not value:
        return None
    return json.loads(value)
