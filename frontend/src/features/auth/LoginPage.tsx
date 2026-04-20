import { useState } from "react";

import type { LoginForm } from "../../types/protocol";


interface LoginPageProps {
  isSubmitting: boolean;
  error: string | null;
  onSubmit: (form: LoginForm) => Promise<void>;
}

const demoAccount = {
  email: "analyst@demo.ai",
  password: "demo123456",
};


export function LoginPage({ isSubmitting, error, onSubmit }: LoginPageProps) {
  const [form, setForm] = useState<LoginForm>(demoAccount);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(form);
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <div className="login-copy">
          <p className="app-kicker">Live API Access</p>
          <h1>登录智能数据分析平台</h1>
          <p>
            当前登录页用于本地测试，登录后进入按后端真实接口驱动的分析工作台。
          </p>
        </div>

        <div className="demo-account">
          <span>测试账号</span>
          <strong>{demoAccount.email}</strong>
          <span>测试密码</span>
          <strong>{demoAccount.password}</strong>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            邮箱
            <input
              name="email"
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm((current) => ({ ...current, email: event.target.value }))
              }
              placeholder="请输入测试邮箱"
            />
          </label>

          <label>
            密码
            <input
              name="password"
              type="password"
              value={form.password}
              onChange={(event) =>
                setForm((current) => ({ ...current, password: event.target.value }))
              }
              placeholder="请输入测试密码"
            />
          </label>

          {error ? <p className="form-error">{error}</p> : null}

          <div className="login-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setForm(demoAccount)}
            >
              填充测试账号
            </button>
            <button type="submit" className="primary-button" disabled={isSubmitting}>
              {isSubmitting ? "登录中..." : "进入控制台"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
