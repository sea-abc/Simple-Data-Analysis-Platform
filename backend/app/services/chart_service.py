from typing import Any


class ChartService:
    def build_chart_spec(
        self,
        question: str,
        rows: list[dict[str, Any]],
    ) -> dict[str, Any] | None:
        if not rows:
            return None

        first_row = rows[0]
        keys = list(first_row.keys())
        if len(keys) < 2:
            return None

        x_key = keys[0]
        y_key = keys[1]
        chart_type = self._choose_chart_type(question, x_key)
        return {
            "type": chart_type,
            "title": f"{x_key} vs {y_key}",
            "description": "根据 NL2SQL 查询结果自动生成的图表规格。",
            "xKey": x_key,
            "yKey": y_key,
            "rows": rows,
        }

    def _choose_chart_type(self, question: str, x_key: str) -> str:
        normalized = f"{question} {x_key}".lower()
        if "占比" in normalized or "比例" in normalized:
            return "pie"
        if "周" in normalized or "月" in normalized or "季度" in normalized or "trend" in normalized:
            return "line"
        return "bar"
