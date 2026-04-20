from app.models.session import MessageRecord


class MemoryService:
    def __init__(self, window_size: int) -> None:
        self.window_size = window_size

    def build_context(self, messages: list[MessageRecord]) -> str:
        recent_messages = messages[-self.window_size :]
        if not recent_messages:
            return ""

        lines = ["以下是最近对话上下文，请在回答当前问题时参考："]
        for message in recent_messages:
            speaker = "用户" if message.role == "user" else "助手"
            lines.append(f"{speaker}: {message.content}")
        return "\n".join(lines)
