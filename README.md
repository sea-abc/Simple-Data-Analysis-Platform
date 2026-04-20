# 智能数据分析平台

一个面向演示和快速验证的智能数据分析项目。

你可以直接用自然语言提问，比如“请总结各区域营收表现，并生成图表”，系统会自动：

- 理解问题
- 生成安全的只读 SQL
- 查询 SQLite 数据库
- 返回文字分析结果
- 给出表格结果和图表规格

整个项目已经打通前后端联调，支持会话管理、历史消息回看、图表刷新，以及 WebSocket 实时事件更新。

## 这是什么项目

这是一个基于大模型的数据分析 MVP，主要用于演示下面这条完整链路：

`自然语言提问 -> 大模型理解 -> NL2SQL -> 查询数据库 -> 生成分析结论 -> 前端展示结果和图表`

项目内置了一份演示数据，适合用于：

- 产品原型展示
- AI 数据分析场景验证
- 前后端联调练习
- LangChain + Qwen3 + FastAPI + React 的组合示例

## 主要能力

- 支持自然语言查询数据库
- 支持多轮会话与历史消息管理
- 支持查看生成的 SQL
- 支持展示查询结果表格
- 支持根据结果自动生成图表规格
- 支持实时事件流更新
- 支持基础异常处理和回归测试

## 技术栈

- 前端：`React` + `Vite` + `TypeScript`
- 后端：`FastAPI`
- 数据库：`SQLite`
- 大模型接入：`Qwen3`
- 智能分析链路：`LangChain`

## 项目结构

```text
数据分析平台/
├── backend/      # FastAPI 后端
├── frontend/     # React 前端
├── Makefile      # 常用启动/测试命令
└── README.md     # 项目说明与操作指南
```

## 环境准备

建议准备以下环境：

- Python `3.11+`
- Node.js `18+`
- npm

如果你要使用真实大模型能力，还需要准备大模型 API Key。

## 配置说明

后端使用仓库里的 `backend/.env` 读取配置。

项目开发时通常至少需要保证下面这项可用：

```env
DASHSCOPE_API_KEY=这里输入你的api key
```

首次使用时，直接打开 `backend/.env`，把占位内容改成你自己的真实密钥即可。

说明：

- 仓库中提交的是可公开分享的模板版 `backend/.env`
- 你本地使用时，只需要把 `DASHSCOPE_API_KEY` 改成自己的值
- 代码中不需要硬编码 API Key

推荐操作步骤：

1. 打开 `backend/.env`
2. 找到 `DASHSCOPE_API_KEY=这里输入你的api key`
3. 替换成你自己的真实 API Key
4. 保存后再启动后端服务

## 一键安装与启动

项目根目录已经提供了 `Makefile`，推荐优先使用。

### 1. 安装后端依赖

```bash
make backend-install
```

### 2. 安装前端依赖

```bash
make frontend-install
```

### 3. 启动后端

```bash
make backend-dev
```

后端默认地址：

- `http://127.0.0.1:8000`

健康检查接口：

- `http://127.0.0.1:8000/api/health`

### 4. 启动前端

```bash
make frontend-dev
```

前端默认地址：

- `http://127.0.0.1:4173`

### 5. 打开浏览器体验

打开：

- `http://127.0.0.1:4173`

进入页面后即可直接进行测试。

## 不用 Makefile 的手动启动方式

如果你更习惯手动执行命令，也可以这样做。

### 后端

```bash
python -m venv .venv
"/root/autodl-tmp/数据分析平台/.venv/bin/pip" install -e "./backend[dev]"
cd backend
"/root/autodl-tmp/数据分析平台/.venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000 --reload
```

启动前请先确认 `backend/.env` 中的 API Key 已经替换完成。

### 前端

```bash
cd frontend
NODE_PATH=/usr/share/nodejs npm install
NODE_PATH=/usr/share/nodejs npm run dev -- --host 127.0.0.1 --port 4173
```

说明：

- 当前仓库的 `Makefile` 已经帮你处理了这套命令
- 某些 Linux 环境里需要加上 `NODE_PATH=/usr/share/nodejs`

## 如何使用

页面主要分为三栏：

### 左侧：会话管理

- 新建会话
- 切换会话
- 删除会话
- 搜索历史会话

### 中间：问答区域

- 输入自然语言问题
- 发送后查看实时分析过程
- 查看返回的 SQL
- 查看结果表格

### 右侧：图表区域

- 自动展示最近一次分析对应的图表
- 会随当前会话内容同步变化

## 推荐测试问题

项目当前内置两类演示数据：

- 区域营收数据
- 用户留存数据

建议优先测试下面这些问题。

### 基础分析

- `请总结各区域营收表现，并生成图表。`
- `请比较 2024Q4 和 2025Q1 的总营收变化。`
- `各区域的总营收分别是多少？`

### 图表场景

- `请按区域展示总营收，并推荐一个图表。`
- `请展示各区域营收和成本对比，并生成图表。`
- `请分析用户留存趋势，并生成图表。`

### 多轮追问

- 第一问：`请先总结各区域营收表现。`
- 第二问：`那成本情况呢？`
- 第三问：`把营收最高的两个区域单独比较一下。`

### 异常路径

- `请分析华中地区的营收表现。`
- `请查询 2026Q1 的营收。`

这些问题适合用来测试：

- 正常问答
- 图表刷新
- 多轮上下文
- 空结果处理
- 前后端联调是否稳定

## 测试命令

### 后端测试

```bash
make backend-test
```

### 前端测试

```bash
make frontend-test
```

### 前端构建

```bash
make frontend-build
```

## 接口说明

后端主要接口如下：

- `GET /api/health`：健康检查
- `GET /api/sessions`：获取会话列表
- `POST /api/sessions`：创建新会话
- `PATCH /api/sessions/{session_id}`：重命名会话
- `DELETE /api/sessions/{session_id}`：删除会话
- `GET /api/sessions/{session_id}/messages`：查看会话历史消息
- `POST /api/chat/query`：提交自然语言问题
- `WS /api/chat/stream/{session_id}`：接收实时事件流

## 常见问题

### 1. 前端能打开，但输入问题没有反应

优先检查：

- 后端是否已经启动
- `backend/.env` 中是否配置了正确的 API Key
- 浏览器控制台是否有跨域或网络报错

### 2. 页面报 CORS 错误

项目已经默认允许下面两个前端开发地址：

- `http://127.0.0.1:4173`
- `http://localhost:4173`

如果你修改了前端端口，需要同步更新后端 CORS 配置。

### 3. WebSocket 没有实时事件

请确认后端环境已安装：

- `websockets`

项目当前已经把它加入了后端依赖。

### 4. 模型调用失败

通常与以下原因有关：

- API Key 无效
- 网络不可用
- 模型服务限流
- DashScope 兼容接口暂时异常

## 停止项目

如果你是前台运行服务，直接在终端中按：

```bash
Ctrl + C
```

分别停止前后端即可。

## 适合放到 GitHub 的说明

这份 README 的目标是让别人拿到仓库后，能快速知道：

- 这是做什么的
- 怎么启动
- 怎么测试
- 怎么排查常见问题

后续如果要推送到 GitHub，建议同时包含：

- 本 README
- 前后端完整代码
- `.gitignore`
- `Makefile`

通常不要提交：

- 本地数据库缓存文件中的敏感数据
- 虚拟环境目录
- `node_modules`

本项目仓库中的 `backend/.env` 是已经脱敏后的模板文件，可以保留；如果你后续改成自己的真实密钥，请不要把真实密钥再次提交上去。
