# RegulaGraph — Atlassian Forge 部署与 Codegeist 2026 参赛操作手册

按下面 6 步操作，大约 **15–20 分钟**即可将 RegulaGraph 真实部署到你的免费 Atlassian Cloud 开发者站点并生成评委可用的安装链接。

---

## 第一步：验证本机 Forge CLI 环境（已为你配置好快捷命令！）

本项目已内置 `npm run forge` 脚本（自动使用升级后的 Homebrew Node 运行 `@forge/cli@16.0.0`），无需手动改全局 PATH：

```bash
cd /Users/quan/code/261206-全网赏金任务/regulagraph
npm run forge -- --version
```

---

## 第二步：注册免费 Atlassian Developer 站点（如已有可跳过）

1. 打开 [developer.atlassian.com](https://developer.atlassian.com) 并注册/登录 Atlassian 账号。
2. 申请免费的 **Atlassian Cloud Developer Site**（免费自带 Jira + Confluence 测试站点，支持 Rovo / Forge 开发）：[go.atlassian.com/cloud-dev](https://go.atlassian.com/cloud-dev)。
3. 在 [id.atlassian.com/manage-profile/security/api-tokens](https://id.atlassian.com/manage-profile/security/api-tokens) 生成一个 **API Token**（给 `forge login` 使用）。

---

## 第三步：登录、注册并部署 RegulaGraph v2

在项目根目录执行：

```bash
cd /Users/quan/code/261206-全网赏金任务/regulagraph

# 1. 登录 Forge CLI（输入邮箱和上一步生成的 API Token）
npm run forge -- login

# 2. 注册为你的专属 Forge 应用（会自动把 manifest.yml 里的占位 app.id 替换成真实 ID）
npm run forge -- register "RegulaGraph"

# 3. 确认前端已构建、测试与官方 lint 全绿
npm test
npm run build:ui
npm run lint

# 4. 部署到 production 供自己测试与评委安装
npm run forge -- deploy -e production
```

> **提示**：如果 `forge deploy` 提示 `@forge/llm` 或 `rovo:mcp` 需要在 Developer Console 开启预览权限，按终端提示链接点一下启用即可；即使评委测试站点未开通 Forge LLM 额度，RegulaGraph 也会自动无感降级到内置确定性 ISO/IEC 规则引擎，所有功能 100% 稳定可用。

---

## 第四步：安装到你的 Jira + Confluence 测试站点并一键导入演示数据

```bash
# 安装到你的 Jira 站点
npm run forge -- install -e production --product jira
# （可选同步授权 Confluence 以便一键发布 DHF 审计页面）
npm run forge -- install -e production --product confluence
```

安装完成后：
1. 在你的 Jira 站点新建一个空项目（建议 Project Key 填 `MED`，名称填 `SmartMed Infusion Pump v2.4`）。
2. 在左侧项目菜单点击 **RegulaGraph Compliance**。
3. 点击右上角紫色按钮 **Load Demo Sandbox** —— 5 秒内自动创建 9 条真实医疗器械合规 Issue + 关联链接 + ISO 14971 FMEA 评分 + 1 条 Suspect 变更漂移告警 + 创世 SHA-256 审计链记录！
4. 点开任意一条 Issue（例如 `MED-5`），即可看到 **RegulaGraph Trace & Risk** Issue Panel！

---

## 第五步：开启 Sharing 链接（Codegeist 评委评测必填！）

1. 打开 [developer.atlassian.com/console/myapps](https://developer.atlassian.com/console/myapps) → 点击 **RegulaGraph**。
2. 左侧菜单进入 **Distribution** → 点击 **Edit** → 选择 **Sharing** 并开启分享开关，填好隐私政策/支持邮箱（可指向你的 GitHub Repo README）。
3. 复制生成的 **Installation Link（安装链接）**——提交 Devpost 时必须贴进去，评委点该链接就能一键装到他们的测试站点！

---

## 第六步：录视频 + 提交 Devpost（截止：2026-12-22 12:00 PM PST = 北京时间 12-23 04:00）

1. 把 `/Users/quan/code/261206-全网赏金任务/regulagraph` 推到一个 **Public GitHub 仓库**（确保包含 `skills/regulagraph-compliance/SKILL.md`）。
2. 按 [`docs/DEMO_SCRIPT_5MIN.md`](./DEMO_SCRIPT_5MIN.md) 录制一条 **3.5–4.5 分钟** 英文/双语字幕高清录屏，上传到 YouTube（Unlisted 或 Public）。
3. 在 Devpost 的 **Codegeist 2026** 页面粘贴 [`docs/DEVPOST_SUBMISSION.md`](./DEVPOST_SUBMISSION.md) 的完整文案，勾选：
   - **Main Track**：`Apps for Specialized Industries`
   - **Bonus Categories**：勾选 `Best App with Atlassian MCP`、`Best Agents`、`Best Apps with Teamwork Graph Integration`！
