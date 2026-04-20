import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import type { ChartSpec, ChatStreamEvent } from "../types/protocol";

vi.mock("../services/api", () => {
  const sessions = [
    {
      id: "session-1",
      title: "区域营收分析",
      preview: "请总结各大区本季度营收表现",
      updated_at: "2026-04-20T08:00:00.000Z",
    },
  ];

  const initialDetail = {
    session: sessions[0],
    messages: [
      {
        id: "msg-1",
        session_id: "session-1",
        role: "user" as const,
        content: "请总结各大区本季度营收表现，并推荐一个适合展示的图表。",
        created_at: "2026-04-20T08:00:00.000Z",
      },
      {
        id: "msg-2",
        session_id: "session-1",
        role: "assistant" as const,
        content: "华东和华南是当前营收的主要贡献区域。",
        created_at: "2026-04-20T08:01:00.000Z",
        sql: "SELECT region, revenue FROM sales_records LIMIT 5;",
        query_result: [
          { region: "华东", revenue: 182 },
          { region: "华南", revenue: 156 },
        ],
        chart_spec: {
          type: "bar",
          title: "区域营收贡献",
          description: "后端返回的图表规格。",
          xKey: "region",
          yKey: "revenue",
          rows: [
            { region: "华东", revenue: 182 },
            { region: "华南", revenue: 156 },
          ],
        },
      },
    ],
  };

  const updatedDetail = {
    session: sessions[0],
    messages: [
      ...initialDetail.messages,
      {
        id: "msg-3",
        session_id: "session-1",
        role: "user" as const,
        content: "帮我看看最近四周的留存趋势",
        created_at: "2026-04-20T08:02:00.000Z",
      },
      {
        id: "msg-4",
        session_id: "session-1",
        role: "assistant" as const,
        content: "近四周留存率呈平稳下滑。",
        created_at: "2026-04-20T08:03:00.000Z",
        sql: "SELECT week, retention_rate FROM customer_retention LIMIT 4;",
        query_result: [
          { week: "第1周", retention_rate: 88 },
          { week: "第2周", retention_rate: 76 },
        ],
        chart_spec: {
          type: "line",
          title: "用户留存趋势",
          description: "后端返回的留存图表。",
          xKey: "week",
          yKey: "retention_rate",
          rows: [
            { week: "第1周", retention_rate: 88 },
            { week: "第2周", retention_rate: 76 },
          ],
        },
      },
    ],
  };
  let hasSentMessage = false;

  return {
    login: vi.fn(async (form: { email: string }) => {
      hasSentMessage = false;
      return {
        name: form.email.split("@")[0] || "demo",
        email: form.email,
      };
    }),
    loadSessions: vi.fn(async () => sessions),
    loadSessionDetail: vi.fn(async () => (hasSentMessage ? updatedDetail : initialDetail)),
    createSession: vi.fn(async () => sessions[0]),
    deleteSession: vi.fn(async () => undefined),
    sendMessage: vi.fn(async () => {
      return {
        task_id: "task-1",
        session_id: "session-1",
        answer_text: "",
        sql: null,
        query_result: [],
        chart_spec: null,
        finish_reason: "in_progress",
        usage: null,
        tool_calls: [],
        events: [],
      };
    }),
    streamChatEvents: vi.fn(
      async (
        _sessionId: string,
        _taskId: string,
        handlers: {
          onEvent: (event: ChatStreamEvent) => void;
          onComplete?: () => void;
        },
      ) => {
      hasSentMessage = true;
      handlers.onEvent({
        type: "final_answer",
        content: "近四周留存率呈平稳下滑。",
      });
      handlers.onEvent({
        type: "chart_spec",
        chart_spec: {
          type: "line",
          title: "用户留存趋势",
          description: "后端返回的留存图表。",
          xKey: "week",
          yKey: "retention_rate",
          rows: [
            { week: "第1周", retention_rate: 88 },
            { week: "第2周", retention_rate: 76 },
          ],
        } satisfies ChartSpec,
      });
      handlers.onEvent({
        type: "assistant_message",
        message: updatedDetail.messages[3],
      });
      handlers.onComplete?.();
      },
    ),
    getLatestChart: vi.fn((messages: Array<{ chart_spec?: object | null }>) => {
      const reversed = [...messages].reverse();
      return reversed.find((message) => message.chart_spec)?.chart_spec ?? null;
    }),
    toResultTable: vi.fn((rows: Array<Record<string, string | number | null>> | null | undefined) =>
      rows && rows.length > 0
        ? {
            columns: Object.keys(rows[0]),
            rows,
          }
        : null,
    ),
  };
});


describe("App", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the login page by default", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "登录智能数据分析平台" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("analyst@demo.ai")).toBeInTheDocument();
  });

  it("allows login and loads the live workspace contract", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "进入控制台" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "智能数据分析平台" })).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "区域营收分析" })).toBeInTheDocument();
    });

    expect(screen.getByRole("heading", { name: "区域营收贡献" })).toBeInTheDocument();
  });

  it("updates chat and chart after sending a backend-aligned prompt", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "进入控制台" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "区域营收分析" })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/输入你的分析问题/), {
      target: { value: "帮我看看最近四周的留存趋势" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送问题" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "用户留存趋势" })).toBeInTheDocument();
    });

    expect(screen.getByText(/近四周留存率呈平稳下滑/)).toBeInTheDocument();
  });
});
