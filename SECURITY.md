# 安全策略 / Security Policy

## 支持的版本

只对**最新发布版本**提供安全修复。请先升级到最新版再报告问题。

| 版本 | 是否维护 |
|---|---|
| 最新 release | 是 |
| 更早版本 | 否 |

## 报告漏洞

**请勿通过公开 issue 报告安全漏洞。**

请使用 GitHub 的私密报告通道：

<https://github.com/CI124/auto-ime/security/advisories/new>

也可以在仓库 Security 标签页点击 *Report a vulnerability*。

请在报告中包含：

- 受影响的扩展版本（`code --list-extensions --show-versions` 中 `CI124.auto-ime` 的版本）
- 操作系统与输入法框架（IBus / Fcitx5 / Windows TSF）
- 复现步骤与影响描述
- 若能提供，最小复现仓库

我们会在 **7 天内**确认收到，并在修复发布后于 Release 说明中致谢（除非你希望匿名）。

## 范围说明

本扩展会调用系统命令切换输入法（Linux：IBus / Fcitx；Windows：键盘布局与 IME 热键）。
**若发现可以借由项目文件内容（而非你主动安装的扩展）触发任意命令执行的问题，属于高危，请立即私密报告。**
