from fastapi import APIRouter, HTTPException, Request

from app.models.session import SessionCreateRequest, SessionDetail, SessionUpdateRequest


router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.get("")
def list_sessions(request: Request) -> dict[str, list[dict]]:
    session_service = request.app.state.session_service
    items = [session.model_dump(mode="json") for session in session_service.list_sessions()]
    return {"items": items}


@router.post("")
def create_session(payload: SessionCreateRequest, request: Request) -> dict[str, dict]:
    session_service = request.app.state.session_service
    session = session_service.create_session(payload.title)
    return {"item": session.model_dump(mode="json")}


@router.patch("/{session_id}")
def rename_session(
    session_id: str,
    payload: SessionUpdateRequest,
    request: Request,
) -> dict[str, dict]:
    session_service = request.app.state.session_service
    session = session_service.update_session_title(session_id, payload.title)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"item": session.model_dump(mode="json")}


@router.delete("/{session_id}")
def delete_session(session_id: str, request: Request) -> dict[str, bool]:
    session_service = request.app.state.session_service
    deleted = session_service.delete_session(session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"deleted": True}


@router.get("/{session_id}/messages")
def get_session_messages(session_id: str, request: Request) -> dict[str, object]:
    session_service = request.app.state.session_service
    session = session_service.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found")
    messages = session_service.list_messages(session_id)
    detail = SessionDetail(session=session, messages=messages)
    return detail.model_dump(mode="json")
