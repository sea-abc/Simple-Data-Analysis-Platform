import { useMemo, useState } from "react";

import { toResultTable } from "../../services/api";
import type { MessageRecord } from "../../types/protocol";


interface ChatPanelProps {
  sessionName: string;
  messages: MessageRecord[];
  workspaceError: string | null;
  isSending: boolean;
  activeTaskId: string | null;
  onSendMessage: (value: string) => Promise<void>;
}


export function ChatPanel({
  sessionName,
  messages,
  workspaceError,
  isSending,
  activeTaskId,
  onSendMessage,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const canSend = draft.trim().length > 0 && !isSending;

  const summary = useMemo(() => {
    const questionCount = messages.filter((message) => message.role === "user").length;
    return `${questionCount} 轮问答`;
  }, [messages]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = draft.trim();
    if (!prompt) {
      return;
    }
    setDraft("");
    await onSendMessage(prompt);
  }

  return (
    <section className="panel chat-panel">
      <div className="panel-heading">
        <div>
          <p className="app-kicker">问答区域</p>
          <h2>{sessionName}</h2>
        </div>
        <span className="pill">{isSending ? "实时处理中" : summary}</span>
      </div>

      <div className="message-list" aria-label="消息列表">
        {messages.map((message) => (
          (() => {
            const resultTable = toResultTable(message.query_result);
            return (
              <article key={message.id} className={`message-card ${message.role}`}>
                <div className="message-meta">
                  <strong>{message.role === "user" ? "你" : "分析助手"}</strong>
                  <span>{new Date(message.created_at).toLocaleTimeString("zh-CN")}</span>
                </div>
                <p className="message-content">{message.content}</p>

                {message.sql ? (
                  <details className="sql-block">
                    <summary>查看生成的 SQL</summary>
                    <pre>{message.sql}</pre>
                  </details>
                ) : null}

                {resultTable ? (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          {resultTable.columns.map((column) => (
                            <th key={column}>{column}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {resultTable.rows.map((row, index) => (
                          <tr key={`${message.id}-${index}`}>
                            {resultTable.columns.map((column) => (
                              <td key={`${column}-${index}`}>{row[column]}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </article>
            );
          })()
        ))}

      </div>

      {workspaceError ? <p className="chart-description">{workspaceError}</p> : null}

      <form className="composer" onSubmit={handleSubmit}>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={4}
          placeholder="输入你的分析问题，例如：按区域看本季度营收贡献，并推荐一个图表。"
          disabled={isSending}
        />
        <div className="composer-actions">
          <span className="composer-hint">
            {isSending && activeTaskId
              ? `任务 ${activeTaskId.slice(0, 8)} 正在通过 WebSocket 实时返回事件。`
              : "当前输入会按后端真实接口字段提交到分析服务。"}
          </span>
          <button type="submit" className="primary-button" disabled={!canSend}>
            {isSending ? "分析中..." : "发送问题"}
          </button>
        </div>
      </form>
    </section>
  );
}
