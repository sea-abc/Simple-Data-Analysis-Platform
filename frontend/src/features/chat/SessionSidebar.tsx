import type { SessionSummary, UserProfile } from "../../types/protocol";


interface SessionSidebarProps {
  user: UserProfile;
  sessions: SessionSummary[];
  activeSessionId: string | null;
  searchValue: string;
  isBusy: boolean;
  onSearchChange: (value: string) => void;
  onCreateSession: () => Promise<void>;
  onSelectSession: (sessionId: string) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onLogout: () => void;
}


export function SessionSidebar({
  user,
  sessions,
  activeSessionId,
  searchValue,
  isBusy,
  onSearchChange,
  onCreateSession,
  onSelectSession,
  onDeleteSession,
  onLogout,
}: SessionSidebarProps) {
  return (
    <aside className="panel sidebar">
      <div className="sidebar-top">
        <div>
          <p className="app-kicker">会话管理</p>
          <h2>你好，{user.name}</h2>
        </div>
        <button type="button" className="ghost-button" onClick={onLogout}>
          退出
        </button>
      </div>

      <div className="sidebar-actions">
        <button type="button" className="primary-button" onClick={onCreateSession} disabled={isBusy}>
          {isBusy ? "处理中..." : "+ 新建会话"}
        </button>
        <input
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="搜索会话"
          aria-label="搜索会话"
          disabled={isBusy}
        />
      </div>

      <div className="session-list" aria-label="会话列表">
        {sessions.length === 0 ? (
          <div className="empty-state compact">
            <strong>没有匹配的会话</strong>
            <span>试试切换关键词，或者新建一个分析会话。</span>
          </div>
        ) : null}

        {sessions.map((session) => {
          const isActive = session.id === activeSessionId;
          return (
            <article key={session.id} className={`session-item ${isActive ? "is-active" : ""}`}>
              <div className="session-item-header">
                <strong>{session.title}</strong>
                <span>{new Date(session.updated_at).toLocaleString("zh-CN")}</span>
              </div>
              <p>{session.preview}</p>
              <div className="session-item-actions">
                <button
                  type="button"
                  className="ghost-button"
                  disabled={isBusy}
                  onClick={() => onSelectSession(session.id)}
                >
                  {isActive ? "当前会话" : "进入会话"}
                </button>
                <button
                  type="button"
                  className="session-delete"
                  disabled={isBusy}
                  onClick={() => onDeleteSession(session.id)}
                >
                  删除
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </aside>
  );
}
