import { useEffect, useMemo, useRef, useState } from "react";

import { LoginPage } from "./features/auth/LoginPage";
import { AppLayout } from "./layout/AppLayout";
import {
  createSession,
  deleteSession,
  getLatestChart,
  loadSessionDetail,
  loadSessions,
  login,
  sendMessage,
  streamChatEvents,
} from "./services/api";
import type {
  ChatStreamEvent,
  ChartSpec,
  MessageRecord,
  SessionSummary,
  UserProfile,
} from "./types/protocol";

interface SessionState {
  sessions: SessionSummary[];
  activeSessionId: string | null;
  searchValue: string;
}

interface ChatState {
  messages: MessageRecord[];
  isSending: boolean;
  activeTaskId: string | null;
}

interface ChartState {
  activeChart: ChartSpec | null;
}

const storageKey = "analytics-platform-user";
const streamingAssistantId = "streaming-assistant";

function upsertMessage(messages: MessageRecord[], nextMessage: MessageRecord): MessageRecord[] {
  const existingIndex = messages.findIndex((message) => message.id === nextMessage.id);
  if (existingIndex >= 0) {
    return messages.map((message, index) => (index === existingIndex ? nextMessage : message));
  }
  return [...messages, nextMessage];
}

function reconcileUserMessage(messages: MessageRecord[], nextMessage: MessageRecord): MessageRecord[] {
  const optimisticIndex = messages.findIndex(
    (message) =>
      message.id.startsWith("temp-") &&
      message.role === "user" &&
      message.content === nextMessage.content,
  );
  if (optimisticIndex >= 0) {
    return messages.map((message, index) => (index === optimisticIndex ? nextMessage : message));
  }
  return upsertMessage(messages, nextMessage);
}

function ensureStreamingAssistant(messages: MessageRecord[], sessionId: string): MessageRecord[] {
  if (messages.some((message) => message.id === streamingAssistantId)) {
    return messages;
  }

  return [
    ...messages,
    {
      id: streamingAssistantId,
      session_id: sessionId,
      role: "assistant",
      content: "正在分析中...",
      created_at: new Date().toISOString(),
      sql: null,
      query_result: null,
      chart_spec: null,
    },
  ];
}

function updateStreamingAssistant(
  messages: MessageRecord[],
  sessionId: string,
  patch: Partial<MessageRecord>,
): MessageRecord[] {
  const nextMessages = ensureStreamingAssistant(messages, sessionId);
  return nextMessages.map((message) =>
    message.id === streamingAssistantId ? { ...message, ...patch } : message,
  );
}

function removeStreamingAssistant(messages: MessageRecord[]): MessageRecord[] {
  return messages.filter((message) => message.id !== streamingAssistantId);
}


export default function App() {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = window.localStorage.getItem(storageKey);
    return saved ? (JSON.parse(saved) as UserProfile) : null;
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [sessionState, setSessionState] = useState<SessionState>({
    sessions: [],
    activeSessionId: null,
    searchValue: "",
  });
  const [chatState, setChatState] = useState<ChatState>({
    messages: [],
    isSending: false,
    activeTaskId: null,
  });
  const [chartState, setChartState] = useState<ChartState>({
    activeChart: null,
  });
  const [isWorkspaceLoading, setIsWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeSessionIdRef.current = sessionState.activeSessionId;
  }, [sessionState.activeSessionId]);

  useEffect(() => {
    if (!user) {
      return;
    }

    let isMounted = true;
    setIsWorkspaceLoading(true);
    setWorkspaceError(null);

    loadWorkspace().catch((error) => {
      if (!isMounted) {
        return;
      }
      setWorkspaceError(error instanceof Error ? error.message : "工作台加载失败。");
      setIsWorkspaceLoading(false);
    });

    return () => {
      isMounted = false;
    };

    async function loadWorkspace() {
      const sessions = await loadSessions();
      if (!isMounted) {
        return;
      }

      const firstSession = sessions[0] ?? null;
      setSessionState({
        sessions,
        activeSessionId: firstSession?.id ?? null,
        searchValue: "",
      });

      if (!firstSession) {
        setChatState({ messages: [], isSending: false, activeTaskId: null });
        setChartState({ activeChart: null });
        setIsWorkspaceLoading(false);
        return;
      }

      const detail = await loadSessionDetail(firstSession.id);
      if (!isMounted) {
        return;
      }

      setChatState({
        messages: detail.messages,
        isSending: false,
        activeTaskId: null,
      });
      setChartState({
        activeChart: getLatestChart(detail.messages),
      });
      setIsWorkspaceLoading(false);
    }
  }, [user]);

  const visibleSessions = useMemo(() => {
    if (!sessionState.searchValue.trim()) {
      return sessionState.sessions;
    }
    const keyword = sessionState.searchValue.trim().toLowerCase();
    return sessionState.sessions.filter((session) => {
      return (
        session.title.toLowerCase().includes(keyword) ||
        session.preview.toLowerCase().includes(keyword)
      );
    });
  }, [sessionState.searchValue, sessionState.sessions]);

  const activeSession = useMemo(() => {
    return sessionState.sessions.find((session) => session.id === sessionState.activeSessionId) ?? null;
  }, [sessionState.activeSessionId, sessionState.sessions]);

  async function handleLogin(form: { email: string; password: string }) {
    try {
      setIsLoggingIn(true);
      setAuthError(null);
      const profile = await login(form);
      setUser(profile);
      window.localStorage.setItem(storageKey, JSON.stringify(profile));
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "登录失败，请稍后重试。");
    } finally {
      setIsLoggingIn(false);
    }
  }

  async function handleCreateSession() {
    setWorkspaceError(null);
    const nextSession = await createSession();
    const detail = await loadSessionDetail(nextSession.id);
    setSessionState((current) => ({
      ...current,
      sessions: [nextSession, ...current.sessions],
      activeSessionId: nextSession.id,
    }));
    setChatState({
      messages: detail.messages,
      isSending: false,
      activeTaskId: null,
    });
    setChartState({ activeChart: getLatestChart(detail.messages) });
  }

  async function handleSelectSession(sessionId: string) {
    setWorkspaceError(null);
    setSessionState((current) => ({
      ...current,
      activeSessionId: sessionId,
    }));

    const detail = await loadSessionDetail(sessionId);
    setChatState({
      messages: detail.messages,
      isSending: false,
      activeTaskId: null,
    });
    setChartState({
      activeChart: getLatestChart(detail.messages),
    });
  }

  async function handleDeleteSession(sessionId: string) {
    setWorkspaceError(null);
    await deleteSession(sessionId);
    const nextSessions = sessionState.sessions.filter((session) => session.id !== sessionId);
    const fallbackSession = nextSessions[0] ?? null;
    setSessionState((current) => ({
      ...current,
      sessions: nextSessions,
      activeSessionId:
        current.activeSessionId === sessionId ? fallbackSession?.id ?? null : current.activeSessionId,
    }));

    if (sessionState.activeSessionId === sessionId) {
      if (fallbackSession) {
        const detail = await loadSessionDetail(fallbackSession.id);
        setChatState({
          messages: detail.messages,
          isSending: false,
          activeTaskId: null,
        });
        setChartState({
          activeChart: getLatestChart(detail.messages),
        });
        return;
      }

      setChatState({
        messages: [],
        isSending: false,
        activeTaskId: null,
      });
      setChartState({ activeChart: null });
    }
  }

  async function handleSendMessage(value: string) {
    if (!activeSession) {
      return;
    }

    setWorkspaceError(null);
    const userMessage: MessageRecord = {
      id: `temp-${Math.random().toString(36).slice(2, 8)}`,
      session_id: activeSession.id,
      role: "user",
      content: value,
      created_at: new Date().toISOString(),
    };

    const optimisticMessages = [...chatState.messages, userMessage];

    setChatState({
      messages: optimisticMessages,
      isSending: true,
      activeTaskId: null,
    });
    setSessionState((current) => ({
      ...current,
      sessions: current.sessions.map((session) =>
        session.id === activeSession.id
          ? {
              ...session,
              preview: value,
              updated_at: new Date().toISOString(),
            }
          : session,
      ),
    }));

    try {
      const response = await sendMessage(activeSession.id, value);
      setChatState((current) => ({
        ...current,
        activeTaskId: response.task_id,
      }));

      for (const rawEvent of response.events) {
        applyStreamEvent(rawEvent as ChatStreamEvent, activeSession.id);
      }

      await streamChatEvents(activeSession.id, response.task_id, {
        onEvent: (event) => {
          applyStreamEvent(event, activeSession.id);
        },
        onError: (error) => {
          setWorkspaceError(error.message);
        },
      });

      const [sessions, detail] = await Promise.all([
        loadSessions(),
        loadSessionDetail(response.session_id),
      ]);

      if (activeSessionIdRef.current === response.session_id) {
        setChatState({
          messages: detail.messages,
          isSending: false,
          activeTaskId: null,
        });
        setChartState({
          activeChart: getLatestChart(detail.messages),
        });
      }

      setSessionState((current) => ({
        ...current,
        sessions,
      }));
    } catch (error) {
      const failedMessage: MessageRecord = {
        id: `error-${Math.random().toString(36).slice(2, 8)}`,
        session_id: activeSession.id,
        role: "assistant",
        content: error instanceof Error ? error.message : "发送失败，请稍后重试。",
        created_at: new Date().toISOString(),
      };
      setChatState({
        messages: [...removeStreamingAssistant(optimisticMessages), failedMessage],
        isSending: false,
        activeTaskId: null,
      });
      setWorkspaceError(failedMessage.content);
    }
  }

  function handleLogout() {
    window.localStorage.removeItem(storageKey);
    setUser(null);
    setAuthError(null);
    setSessionState({ sessions: [], activeSessionId: null, searchValue: "" });
    setChatState({ messages: [], isSending: false, activeTaskId: null });
    setChartState({ activeChart: null });
    setWorkspaceError(null);
  }

  function applyStreamEvent(event: ChatStreamEvent, sessionId: string) {
    if (activeSessionIdRef.current !== sessionId) {
      return;
    }

    switch (event.type) {
      case "user_message":
        setChatState((current) => ({
          ...current,
          messages: reconcileUserMessage(current.messages, event.message),
        }));
        return;
      case "sql_generated":
      case "sql_checked":
        setChatState((current) => ({
          ...current,
          messages: updateStreamingAssistant(current.messages, sessionId, { sql: event.sql }),
        }));
        return;
      case "query_result":
        setChatState((current) => ({
          ...current,
          messages: updateStreamingAssistant(current.messages, sessionId, {
            query_result: event.rows,
          }),
        }));
        return;
      case "chart_spec":
        setChatState((current) => ({
          ...current,
          messages: updateStreamingAssistant(current.messages, sessionId, {
            chart_spec: event.chart_spec,
          }),
        }));
        setChartState({ activeChart: event.chart_spec });
        return;
      case "final_answer":
        setChatState((current) => ({
          ...current,
          messages: updateStreamingAssistant(current.messages, sessionId, {
            content: event.content,
          }),
        }));
        setSessionState((current) => ({
          ...current,
          sessions: current.sessions.map((session) =>
            session.id === sessionId
              ? {
                  ...session,
                  preview: event.content.slice(0, 120),
                  updated_at: new Date().toISOString(),
                }
              : session,
          ),
        }));
        return;
      case "assistant_message":
        setChatState((current) => ({
          ...current,
          messages: upsertMessage(removeStreamingAssistant(current.messages), event.message),
        }));
        if (event.message.chart_spec) {
          setChartState({ activeChart: event.message.chart_spec });
        }
        return;
      case "error":
        setWorkspaceError(event.message);
        setChatState((current) => ({
          ...current,
          messages: updateStreamingAssistant(current.messages, sessionId, {
            content: `分析失败：${event.message}`,
          }),
        }));
        return;
      default:
        return;
    }
  }

  if (!user) {
    return <LoginPage isSubmitting={isLoggingIn} error={authError} onSubmit={handleLogin} />;
  }

  if (isWorkspaceLoading && sessionState.sessions.length === 0) {
    return (
      <main className="login-shell">
        <section className="login-card">
          <p className="app-kicker">Workspace Loading</p>
          <h1>正在准备分析工作台</h1>
          <p>正在载入真实会话、历史消息和图表快照，请稍候片刻。</p>
        </section>
      </main>
    );
  }

  return (
    <AppLayout
      user={user}
      sessions={visibleSessions}
      activeSessionId={sessionState.activeSessionId}
      activeSessionName={activeSession?.title ?? "请选择会话"}
      messages={chatState.messages}
      activeChart={chartState.activeChart}
      workspaceError={workspaceError}
      searchValue={sessionState.searchValue}
      isSending={chatState.isSending}
      activeTaskId={chatState.activeTaskId}
      onSearchChange={(value) =>
        setSessionState((current) => ({
          ...current,
          searchValue: value,
        }))
      }
      onCreateSession={handleCreateSession}
      onSelectSession={handleSelectSession}
      onDeleteSession={handleDeleteSession}
      onSendMessage={handleSendMessage}
      onLogout={handleLogout}
    />
  );
}
