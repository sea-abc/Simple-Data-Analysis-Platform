import { ChartPanel } from "../features/chart/ChartPanel";
import { ChatPanel } from "../features/chat/ChatPanel";
import { SessionSidebar } from "../features/chat/SessionSidebar";
import type { ChartSpec, MessageRecord, SessionSummary, UserProfile } from "../types/protocol";

interface AppLayoutProps {
  user: UserProfile;
  sessions: SessionSummary[];
  activeSessionId: string | null;
  activeSessionName: string;
  messages: MessageRecord[];
  activeChart: ChartSpec | null;
  workspaceError: string | null;
  searchValue: string;
  isSending: boolean;
  activeTaskId: string | null;
  onSearchChange: (value: string) => void;
  onCreateSession: () => Promise<void>;
  onSelectSession: (sessionId: string) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onSendMessage: (value: string) => Promise<void>;
  onLogout: () => void;
}


export function AppLayout({
  user,
  sessions,
  activeSessionId,
  activeSessionName,
  messages,
  activeChart,
  workspaceError,
  searchValue,
  isSending,
  activeTaskId,
  onSearchChange,
  onCreateSession,
  onSelectSession,
  onDeleteSession,
  onSendMessage,
  onLogout,
}: AppLayoutProps) {
  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="app-kicker">Phase 4 Integrated Workspace</p>
          <h1>智能数据分析平台</h1>
        </div>
        <p className="app-subtitle">
          当前页面已打通真实 REST 与 WebSocket 链路，支持实时事件更新、SQL 预览和图表同步刷新。
        </p>
      </header>

      <section className="columns" aria-label="应用布局容器">
        <SessionSidebar
          user={user}
          sessions={sessions}
          activeSessionId={activeSessionId}
          searchValue={searchValue}
          isBusy={isSending}
          onSearchChange={onSearchChange}
          onCreateSession={onCreateSession}
          onSelectSession={onSelectSession}
          onDeleteSession={onDeleteSession}
          onLogout={onLogout}
        />
        <ChatPanel
          sessionName={activeSessionName}
          messages={messages}
          workspaceError={workspaceError}
          isSending={isSending}
          activeTaskId={activeTaskId}
          onSendMessage={onSendMessage}
        />
        <ChartPanel chart={activeChart} />
      </section>
    </main>
  );
}
