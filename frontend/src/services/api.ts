import type {
  ChatStreamEvent,
  ChatQueryResponse,
  LoginForm,
  MessageRecord,
  ResultTable,
  SessionCreateResponse,
  SessionDetail,
  SessionsResponse,
  SessionSummary,
  UserProfile,
} from "../types/protocol";


const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000/api";
const WS_BASE_URL = API_BASE_URL.replace(/^http/, "ws").replace(/\/api$/, "");


async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let detail = `请求失败: ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      detail = payload.detail ?? detail;
    } catch {
      // Ignore JSON parse failures for non-JSON responses.
    }
    throw new Error(detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentLength = response.headers.get("content-length");
  if (contentLength === "0") {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }

  return JSON.parse(text) as T;
}


export async function login(form: LoginForm): Promise<UserProfile> {
  await sleep(300);
  if (!form.email || !form.password) {
    throw new Error("请输入邮箱和密码。");
  }
  return {
    name: form.email.split("@")[0] || "demo",
    email: form.email,
  };
}


export async function loadSessions(): Promise<SessionSummary[]> {
  const response = await request<SessionsResponse>("/sessions");
  return response.items;
}


export async function loadSessionDetail(sessionId: string): Promise<SessionDetail> {
  return request<SessionDetail>(`/sessions/${sessionId}/messages`);
}


export async function createSession(title = "新建分析会话"): Promise<SessionSummary> {
  const response = await request<SessionCreateResponse>("/sessions", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
  return response.item;
}


export async function deleteSession(sessionId: string): Promise<void> {
  await request(`/sessions/${sessionId}`, {
    method: "DELETE",
  });
}


export async function sendMessage(
  sessionId: string,
  question: string,
): Promise<ChatQueryResponse> {
  return request<ChatQueryResponse>("/chat/query", {
    method: "POST",
    body: JSON.stringify({ session_id: sessionId, question }),
  });
}


export function streamChatEvents(
  sessionId: string,
  taskId: string,
  handlers: {
    onEvent: (event: ChatStreamEvent) => void;
    onError?: (error: Error) => void;
    onComplete?: () => void;
  },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const websocket = new WebSocket(`${WS_BASE_URL}/api/chat/stream/${sessionId}?task_id=${taskId}`);
    let settled = false;

    websocket.onmessage = (messageEvent) => {
      const event = JSON.parse(messageEvent.data) as ChatStreamEvent;
      if (event.type === "stream_complete") {
        handlers.onComplete?.();
        settled = true;
        websocket.close();
        resolve();
        return;
      }

      handlers.onEvent(event);
    };

    websocket.onerror = () => {
      const error = new Error("实时连接中断，请稍后重试。");
      handlers.onError?.(error);
      if (!settled) {
        settled = true;
        reject(error);
      }
    };

    websocket.onclose = () => {
      if (!settled) {
        const error = new Error("实时连接已关闭。");
        handlers.onError?.(error);
        settled = true;
        reject(error);
      }
    };
  });
}


export function getLatestChart(messages: MessageRecord[]) {
  const reversed = [...messages].reverse();
  const messageWithChart = reversed.find((message) => message.chart_spec);
  return messageWithChart?.chart_spec ?? null;
}


export function toResultTable(
  rows: Array<Record<string, string | number | null>> | null | undefined,
): ResultTable | null {
  if (!rows || rows.length === 0) {
    return null;
  }

  const columns = Object.keys(rows[0]);
  return { columns, rows };
}


function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
