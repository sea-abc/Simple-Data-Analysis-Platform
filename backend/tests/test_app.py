import time

from fastapi.testclient import TestClient

from app.main import app


def test_healthcheck_returns_ok() -> None:
    with TestClient(app) as client:
        response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_openapi_contains_expected_routes() -> None:
    with TestClient(app) as client:
        response = client.get("/openapi.json")

    paths = response.json()["paths"]
    assert "/api/health" in paths
    assert "/api/sessions" in paths
    assert "/api/chat/query" in paths


def test_cors_preflight_allows_frontend_origin() -> None:
    with TestClient(app) as client:
        response = client.options(
            "/api/sessions",
            headers={
                "Origin": "http://127.0.0.1:4173",
                "Access-Control-Request-Method": "GET",
            },
        )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:4173"


def test_session_crud_and_messages_endpoint() -> None:
    with TestClient(app) as client:
        created = client.post("/api/sessions", json={"title": "测试会话"})
        assert created.status_code == 200
        session_id = created.json()["item"]["id"]

        listed = client.get("/api/sessions")
        assert listed.status_code == 200
        assert any(item["id"] == session_id for item in listed.json()["items"])

        renamed = client.patch(f"/api/sessions/{session_id}", json={"title": "新标题"})
        assert renamed.status_code == 200
        assert renamed.json()["item"]["title"] == "新标题"

        detail = client.get(f"/api/sessions/{session_id}/messages")
        assert detail.status_code == 200
        assert detail.json()["session"]["id"] == session_id
        assert detail.json()["messages"] == []

        deleted = client.delete(f"/api/sessions/{session_id}")
        assert deleted.status_code == 200
        assert deleted.json()["deleted"] is True


def test_chat_query_returns_standardized_payload() -> None:
    fake_result = {
        "answer_text": "华东和华南是 revenue 最高的两个区域。",
        "sql": "SELECT region, revenue FROM sales_records ORDER BY revenue DESC LIMIT 2;",
        "query_result": [{"region": "华东", "revenue": 205}, {"region": "华南", "revenue": 164}],
        "chart_spec": {"type": "bar", "xKey": "region", "yKey": "revenue"},
        "finish_reason": "stop",
        "usage": {"input_tokens": 10, "output_tokens": 5, "total_tokens": 15},
        "tool_calls": [{"name": "sql_db_query", "args": {"query": "SELECT ..."}}],
        "events": [{"type": "sql_generated", "sql": "SELECT ..."}],
        "raw_model_payload": [],
    }

    with TestClient(app) as client:
        client.app.state.nl2sql_service.process_question = lambda question, history: fake_result
        created = client.post("/api/sessions", json={"title": "查询测试"})
        session_id = created.json()["item"]["id"]

        response = client.post(
            "/api/chat/query",
            json={"session_id": session_id, "question": "请找出 revenue 最高的两个区域"},
        )

        assert response.status_code == 200
        body = response.json()
        assert body["session_id"] == session_id
        assert body["answer_text"] == ""
        assert body["sql"] is None
        assert body["finish_reason"] == "in_progress"
        assert body["events"][0]["type"] == "user_message"

        for _ in range(50):
            history = client.get(f"/api/sessions/{session_id}/messages")
            if len(history.json()["messages"]) == 2:
                break
            time.sleep(0.02)

        assert history.status_code == 200
        assert len(history.json()["messages"]) == 2
        assert history.json()["messages"][1]["content"] == fake_result["answer_text"]


def test_websocket_replays_latest_task_events() -> None:
    fake_result = {
        "answer_text": "完成查询。",
        "sql": "SELECT 1;",
        "query_result": [{"value": 1}],
        "chart_spec": None,
        "finish_reason": "stop",
        "usage": {"input_tokens": 1, "output_tokens": 1, "total_tokens": 2},
        "tool_calls": [{"name": "sql_db_query", "args": {"query": "SELECT 1;"}}],
        "events": [
            {"type": "sql_generated", "sql": "SELECT 1;"},
            {"type": "query_result", "rows": [{"value": 1}]},
        ],
        "raw_model_payload": [],
    }

    with TestClient(app) as client:
        client.app.state.nl2sql_service.process_question = lambda question, history: fake_result
        created = client.post("/api/sessions", json={"title": "ws 测试"})
        session_id = created.json()["item"]["id"]
        query_response = client.post(
            "/api/chat/query",
            json={"session_id": session_id, "question": "执行测试查询"},
        )
        task_id = query_response.json()["task_id"]

        with client.websocket_connect(f"/api/chat/stream/{session_id}?task_id={task_id}") as websocket:
            first_event = websocket.receive_json()
            assert first_event["type"] == "user_message"

            received_types = [first_event["type"]]
            while True:
                event = websocket.receive_json()
                received_types.append(event["type"])
                if event["type"] == "stream_complete":
                    break

        assert "sql_generated" in received_types
        assert "query_result" in received_types
        assert "assistant_message" in received_types


def test_websocket_waits_for_background_events() -> None:
    def delayed_result(question, history):
        time.sleep(0.05)
        return {
            "answer_text": "后台任务完成。",
            "sql": "SELECT 1;",
            "query_result": [{"value": 1}],
            "chart_spec": None,
            "finish_reason": "stop",
            "usage": {"input_tokens": 1, "output_tokens": 1, "total_tokens": 2},
            "tool_calls": [],
            "events": [{"type": "final_answer", "content": "后台任务完成。"}],
            "raw_model_payload": [],
        }

    with TestClient(app) as client:
        client.app.state.nl2sql_service.process_question = delayed_result
        created = client.post("/api/sessions", json={"title": "异步 ws 测试"})
        session_id = created.json()["item"]["id"]
        query_response = client.post(
            "/api/chat/query",
            json={"session_id": session_id, "question": "执行异步查询"},
        )
        task_id = query_response.json()["task_id"]

        with client.websocket_connect(f"/api/chat/stream/{session_id}?task_id={task_id}") as websocket:
            received_types = []
            while True:
                event = websocket.receive_json()
                received_types.append(event["type"])
                if event["type"] == "stream_complete":
                    break

        assert received_types[0] == "user_message"
        assert "final_answer" in received_types
        assert "assistant_message" in received_types
