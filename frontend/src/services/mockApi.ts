import type {
  ChartSpec,
  ChatMessage,
  LoginForm,
  ResultTable,
  SessionDetail,
  SessionSummary,
  UserProfile,
} from "../types/protocol";


const now = () => new Date().toISOString();

const revenueRows = [
  { label: "华东", value: 182, share: 31 },
  { label: "华南", value: 156, share: 27 },
  { label: "华北", value: 121, share: 21 },
  { label: "西南", value: 77, share: 13 },
  { label: "其他", value: 48, share: 8 },
];

const retentionRows = [
  { label: "第 1 周", value: 88 },
  { label: "第 2 周", value: 76 },
  { label: "第 3 周", value: 71 },
  { label: "第 4 周", value: 67 },
];

const costRows = [
  { label: "广告投放", value: 98 },
  { label: "云资源", value: 63 },
  { label: "销售激励", value: 54 },
  { label: "客服运营", value: 38 },
];

function toTable(rows: Array<Record<string, string | number>>): ResultTable {
  return {
    columns: Object.keys(rows[0] ?? {}),
    rows,
  };
}

function createAssistantMessage(
  id: string,
  content: string,
  sql: string,
  chartSpec: ChartSpec,
  resultTable: ResultTable,
): ChatMessage {
  return {
    id,
    role: "assistant",
    content,
    timestamp: now(),
    sql,
    chartSpec,
    resultTable,
    status: "done",
  };
}

const insights = {
  revenue: {
    sql: "SELECT region AS label, revenue_million AS value, share_percent AS share FROM regional_revenue ORDER BY revenue_million DESC LIMIT 5;",
    chartSpec: {
      type: "bar",
      title: "区域营收贡献",
      description: "用于演示多区域营收分布的 mock 图表。",
      unit: "百万元",
      xKey: "label",
      yKey: "value",
      rows: revenueRows,
    } satisfies ChartSpec,
    resultTable: toTable(
      revenueRows.map((row) => ({
        区域: row.label,
        营收_百万元: row.value,
        占比_百分比: `${row.share}%`,
      })),
    ),
    content:
      "从 mock 数据看，华东和华南是当前营收的主要贡献区域，合计占比接近 60%。如果后续要继续分析，可以沿着区域-渠道-产品三级维度继续下钻。",
  },
  retention: {
    sql: "SELECT retention_week AS label, retention_rate AS value FROM user_retention ORDER BY retention_week ASC;",
    chartSpec: {
      type: "line",
      title: "用户留存趋势",
      description: "用于演示周留存走势的 mock 图表。",
      unit: "%",
      xKey: "label",
      yKey: "value",
      rows: retentionRows,
    } satisfies ChartSpec,
    resultTable: toTable(
      retentionRows.map((row) => ({
        周期: row.label,
        留存率_百分比: row.value,
      })),
    ),
    content:
      "近四周留存率呈平稳下滑，前两周下降更明显，说明新用户激活后的持续使用还有优化空间。Phase 2 这里先用 mock 数据把多轮分析体验跑通。",
  },
  cost: {
    sql: "SELECT cost_type AS label, amount_million AS value FROM operating_cost ORDER BY amount_million DESC;",
    chartSpec: {
      type: "pie",
      title: "运营成本构成",
      description: "用于演示成本拆解的 mock 图表。",
      unit: "百万元",
      xKey: "label",
      yKey: "value",
      rows: costRows,
    } satisfies ChartSpec,
    resultTable: toTable(
      costRows.map((row) => ({
        成本项: row.label,
        金额_百万元: row.value,
      })),
    ),
    content:
      "当前成本主要集中在广告投放和云资源，两项合计占比超过一半。后续如果接入真实后端，就可以把这类结果改成模型生成的结构化分析。",
  },
};

function inferInsight(prompt: string) {
  const lower = prompt.toLowerCase();
  if (lower.includes("留存") || lower.includes("retention")) {
    return insights.retention;
  }
  if (lower.includes("成本") || lower.includes("expense") || lower.includes("cost")) {
    return insights.cost;
  }
  return insights.revenue;
}

const sessionSeed: SessionDetail[] = [
  {
    id: "session-1",
    name: "区域营收分析",
    updatedAt: "刚刚",
    preview: "请总结各大区本季度营收表现",
    messages: [
      {
        id: "msg-1",
        role: "user",
        content: "请总结各大区本季度营收表现，并推荐一个适合展示的图表。",
        timestamp: now(),
      },
      createAssistantMessage(
        "msg-2",
        insights.revenue.content,
        insights.revenue.sql,
        insights.revenue.chartSpec,
        insights.revenue.resultTable,
      ),
    ],
  },
  {
    id: "session-2",
    name: "用户留存复盘",
    updatedAt: "10 分钟前",
    preview: "最近四周的用户留存怎么样",
    messages: [
      {
        id: "msg-3",
        role: "user",
        content: "最近四周的用户留存怎么样？",
        timestamp: now(),
      },
      createAssistantMessage(
        "msg-4",
        insights.retention.content,
        insights.retention.sql,
        insights.retention.chartSpec,
        insights.retention.resultTable,
      ),
    ],
  },
  {
    id: "session-3",
    name: "成本结构观察",
    updatedAt: "30 分钟前",
    preview: "看看当前主要成本项",
    messages: [
      {
        id: "msg-5",
        role: "user",
        content: "看看当前主要成本项。",
        timestamp: now(),
      },
      createAssistantMessage(
        "msg-6",
        insights.cost.content,
        insights.cost.sql,
        insights.cost.chartSpec,
        insights.cost.resultTable,
      ),
    ],
  },
];

export async function login(form: LoginForm): Promise<UserProfile> {
  await sleep(500);
  if (!form.email || !form.password) {
    throw new Error("请输入邮箱和密码。");
  }
  return {
    name: form.email.split("@")[0] || "demo",
    email: form.email,
  };
}

export async function loadSessions(): Promise<SessionDetail[]> {
  await sleep(200);
  return structuredClone(sessionSeed);
}

export async function createSession(): Promise<SessionDetail> {
  await sleep(200);
  const timestamp = now();
  return {
    id: `session-${Math.random().toString(36).slice(2, 8)}`,
    name: "新建分析会话",
    updatedAt: "刚刚",
    preview: "从这里开始新的问题",
    messages: [
      {
        id: `msg-${Math.random().toString(36).slice(2, 8)}`,
        role: "assistant",
        content: "新会话已创建。你可以直接输入一个分析问题，例如“按区域看本季度营收贡献”。",
        timestamp,
        status: "done",
      },
    ],
  };
}

export async function deleteSession(
  sessions: SessionDetail[],
  sessionId: string,
): Promise<SessionDetail[]> {
  await sleep(150);
  return sessions.filter((session) => session.id !== sessionId);
}

export async function sendMessage(prompt: string): Promise<ChatMessage> {
  await sleep(900);
  const insight = inferInsight(prompt);
  return createAssistantMessage(
    `msg-${Math.random().toString(36).slice(2, 8)}`,
    insight.content,
    insight.sql,
    insight.chartSpec,
    insight.resultTable,
  );
}

export function getSessionSummaries(sessions: SessionDetail[]): SessionSummary[] {
  return sessions.map(({ id, name, preview, updatedAt }) => ({
    id,
    name,
    preview,
    updatedAt,
  }));
}

export function getLatestChart(messages: ChatMessage[]): ChartSpec | null {
  const reversed = [...messages].reverse();
  const messageWithChart = reversed.find((message) => message.chartSpec);
  return messageWithChart?.chartSpec ?? null;
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
