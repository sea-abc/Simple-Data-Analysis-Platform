from collections import defaultdict
from dataclasses import dataclass, field
from threading import Condition, Lock
from typing import Any


@dataclass
class TaskEventLog:
    session_id: str
    task_id: str
    events: list[dict[str, Any]] = field(default_factory=list)
    completed: bool = False


class StreamService:
    def __init__(self) -> None:
        self._condition = Condition(Lock())
        self._tasks: dict[str, TaskEventLog] = {}
        self._latest_task_by_session: dict[str, str] = {}
        self._session_events: dict[str, list[dict[str, Any]]] = defaultdict(list)

    def start_task(self, session_id: str, task_id: str) -> None:
        with self._condition:
            self._tasks[task_id] = TaskEventLog(session_id=session_id, task_id=task_id)
            self._latest_task_by_session[session_id] = task_id
            self._session_events[session_id] = []
            self._condition.notify_all()

    def publish(self, task_id: str, event: dict[str, Any]) -> None:
        with self._condition:
            task = self._tasks[task_id]
            task.events.append(event)
            self._session_events[task.session_id].append(event)
            self._condition.notify_all()

    def complete(self, task_id: str) -> None:
        with self._condition:
            task = self._tasks.get(task_id)
            if task is None:
                return
            task.completed = True
            self._condition.notify_all()

    def get_task_events(self, task_id: str) -> list[dict[str, Any]]:
        with self._condition:
            task = self._tasks.get(task_id)
            if not task:
                return []
            return list(task.events)

    def get_latest_session_events(self, session_id: str) -> list[dict[str, Any]]:
        with self._condition:
            return list(self._session_events.get(session_id, []))

    def get_latest_task_id(self, session_id: str) -> str | None:
        with self._condition:
            return self._latest_task_by_session.get(session_id)

    def wait_for_events(
        self,
        task_id: str,
        cursor: int,
        timeout: float = 1.0,
    ) -> tuple[list[dict[str, Any]], bool]:
        with self._condition:
            task = self._tasks.get(task_id)
            if task is None:
                return [], True

            self._condition.wait_for(
                lambda: len(task.events) > cursor or task.completed,
                timeout=timeout,
            )

            updated_task = self._tasks.get(task_id)
            if updated_task is None:
                return [], True

            return list(updated_task.events[cursor:]), updated_task.completed
