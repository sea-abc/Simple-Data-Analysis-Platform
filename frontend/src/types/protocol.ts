export type Role = "user" | "assistant";

export type ChartType = "bar" | "line" | "pie" | string;

export interface ResultTable {
  columns: string[];
  rows: Array<Record<string, string | number | null>>;
}

export interface ChartSpec {
  type: ChartType;
  title: string;
  description: string;
  xKey: string;
  yKey: string;
  rows: Array<Record<string, string | number | null>>;
}

export interface MessageRecord {
  id: string;
  session_id: string;
  role: Role;
  content: string;
  created_at: string;
  sql?: string;
  query_result?: Array<Record<string, string | number | null>> | null;
  chart_spec?: ChartSpec | null;
}

export interface SessionSummary {
  id: string;
  title: string;
  preview: string;
  updated_at: string;
}

export interface SessionDetail {
  session: SessionSummary;
  messages: MessageRecord[];
}

export interface UserProfile {
  name: string;
  email: string;
}

export interface LoginForm {
  email: string;
  password: string;
}

export interface SessionsResponse {
  items: SessionSummary[];
}

export interface SessionCreateResponse {
  item: SessionSummary;
}

export interface ChatQueryResponse {
  task_id: string;
  session_id: string;
  answer_text: string;
  sql?: string | null;
  query_result: Array<Record<string, string | number | null>>;
  chart_spec?: ChartSpec | null;
  finish_reason: string;
  usage?: Record<string, unknown> | null;
  tool_calls: Array<Record<string, unknown>>;
  events: Array<Record<string, unknown>>;
}

export interface UserMessageEvent {
  type: "user_message";
  message: MessageRecord;
}

export interface AssistantMessageEvent {
  type: "assistant_message";
  message: MessageRecord;
}

export interface SqlEvent {
  type: "sql_generated" | "sql_checked";
  sql: string;
}

export interface QueryResultEvent {
  type: "query_result";
  rows: Array<Record<string, string | number | null>>;
  raw?: string;
}

export interface ChartSpecEvent {
  type: "chart_spec";
  chart_spec: ChartSpec;
}

export interface FinalAnswerEvent {
  type: "final_answer";
  content: string;
}

export interface ErrorEventPayload {
  type: "error";
  message: string;
}

export interface StreamCompleteEvent {
  type: "stream_complete";
}

export interface UnknownStreamEvent {
  type: string;
  [key: string]: unknown;
}

export type ChatStreamEvent =
  | UserMessageEvent
  | AssistantMessageEvent
  | SqlEvent
  | QueryResultEvent
  | ChartSpecEvent
  | FinalAnswerEvent
  | ErrorEventPayload
  | StreamCompleteEvent
  | UnknownStreamEvent;
