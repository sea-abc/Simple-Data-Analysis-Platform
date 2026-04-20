import uuid
from threading import Thread

from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi import FastAPI

from app.models.session import ChatQueryRequest, ChatQueryResponse


router = APIRouter(prefix="/chat", tags=["chat"])


def _run_chat_task(
    app: FastAPI,
    session_id: str,
    question: str,
    history: list,
    task_id: str,
) -> None:
    session_service = app.state.session_service
    nl2sql_service = app.state.nl2sql_service
    stream_service = app.state.stream_service

    try:
        result = nl2sql_service.process_question(question, history)
        assistant_message = session_service.add_message(
            session_id=session_id,
            role="assistant",
            content=result["answer_text"],
            sql=result["sql"],
            query_result=result["query_result"],
            chart_spec=result["chart_spec"],
        )

        for event in result["events"]:
            stream_service.publish(task_id, event)

        stream_service.publish(
            task_id,
            {
                "type": "assistant_message",
                "message": assistant_message.model_dump(mode="json"),
            },
        )
    except Exception as exc:
        error_message = session_service.add_message(
            session_id=session_id,
            role="assistant",
            content=f"分析失败：{exc}",
        )
        stream_service.publish(task_id, {"type": "error", "message": str(exc)})
        stream_service.publish(
            task_id,
            {
                "type": "assistant_message",
                "message": error_message.model_dump(mode="json"),
            },
        )
    finally:
        stream_service.complete(task_id)


@router.post("/query")
def query_chat(payload: ChatQueryRequest, request: Request) -> ChatQueryResponse:
    session_service = request.app.state.session_service
    stream_service = request.app.state.stream_service

    session = session_service.get_session(payload.session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found")

    history = session_service.list_messages(payload.session_id)
    task_id = str(uuid.uuid4())
    stream_service.start_task(payload.session_id, task_id)

    user_message = session_service.add_message(
        session_id=payload.session_id,
        role="user",
        content=payload.question,
    )
    stream_service.publish(
        task_id,
        {
            "type": "user_message",
            "message": user_message.model_dump(mode="json"),
        },
    )

    Thread(
        target=_run_chat_task,
        args=(request.app, payload.session_id, payload.question, history, task_id),
        daemon=True,
    ).start()

    return ChatQueryResponse(
        task_id=task_id,
        session_id=payload.session_id,
        answer_text="",
        sql=None,
        query_result=[],
        chart_spec=None,
        finish_reason="in_progress",
        usage=None,
        tool_calls=[],
        events=stream_service.get_task_events(task_id),
    )


@router.websocket("/stream/{session_id}")
async def stream_chat_events(websocket: WebSocket, session_id: str) -> None:
    await websocket.accept()
    stream_service = websocket.app.state.stream_service
    task_id = websocket.query_params.get("task_id") or stream_service.get_latest_task_id(session_id)

    try:
        if task_id:
            cursor = 0
            while True:
                events, completed = stream_service.wait_for_events(task_id, cursor, timeout=1.0)
                for event in events:
                    await websocket.send_json(event)
                cursor += len(events)
                if completed and not events:
                    break
        else:
            for event in stream_service.get_latest_session_events(session_id):
                await websocket.send_json(event)
        await websocket.send_json({"type": "stream_complete"})
    except WebSocketDisconnect:
        return
    finally:
        await websocket.close()
