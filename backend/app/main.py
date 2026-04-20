from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import chat, health, sessions
from app.core.config import get_settings
from app.core.llm import build_chat_model
from app.db.sqlite import SQLiteClient
from app.services.chart_service import ChartService
from app.services.database_bootstrap import (
    bootstrap_analytics_database,
    bootstrap_app_database,
)
from app.services.memory_service import MemoryService
from app.services.nl2sql_service import NL2SQLService
from app.services.session_service import SessionService
from app.services.stream_service import StreamService


settings = get_settings()
db_client = SQLiteClient(settings.app_sqlite_path)


@asynccontextmanager
async def lifespan(app: FastAPI):
    bootstrap_app_database(settings.app_sqlite_path)
    bootstrap_analytics_database(settings.analytics_sqlite_path)
    db_client.initialize()
    model = build_chat_model(settings)
    session_service = SessionService(db_client)
    memory_service = MemoryService(window_size=settings.memory_window_size)
    chart_service = ChartService()
    stream_service = StreamService()
    nl2sql_service = NL2SQLService(
        settings=settings,
        model=model,
        chart_service=chart_service,
        memory_service=memory_service,
    )

    app.state.session_service = session_service
    app.state.memory_service = memory_service
    app.state.chart_service = chart_service
    app.state.stream_service = stream_service
    app.state.nl2sql_service = nl2sql_service
    yield


app = FastAPI(
    title=settings.app_name,
    debug=settings.debug,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix=settings.api_prefix)
app.include_router(sessions.router, prefix=settings.api_prefix)
app.include_router(chat.router, prefix=settings.api_prefix)
