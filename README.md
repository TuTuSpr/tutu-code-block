# TuTu Code Block

Use a compact toolbar in Obsidian Live Preview to choose a language, name a code block, fold it or copy just its contents. Click a line number to highlight the line. Notes remain Markdown.

**0.1.1 · Preview · Obsidian 1.16.0+**  
[中文使用说明](#中文使用说明) · [Releases](https://github.com/TuTuSpr/tutu-code-block/releases) · [Example note](Example.md)

## Try it

1. Use a separate test vault. Extract the plugin ZIP into `<vault>/.obsidian/plugins/`. The folder `tutu-code-block` should directly contain `main.js`, `manifest.json` and `styles.css`. GitHub's source archive is for developers.
2. Reopen the vault and enable **TuTu Code Block** in **Settings → Community plugins**. Keep other code block enhancers off while testing.
3. In Live Preview, use the command palette to run **TuTu Code Block: Insert code block with language**. Select text first to wrap it, or start on an empty line. You can also use Obsidian's built-in slash commands.
4. Click a language to change it. Edit the title in place. Press Enter or click away to save, Escape to cancel, or clear it to remove it. Click the arrow to fold. Click a line number to toggle its highlight. Copy excludes the header, line numbers and Markdown fences.
5. Switch to Reading view to wrap lines or resize a tall block using the lower corner on desktop. Switch to Source mode to see the underlying Markdown. The opening or closing fence can also appear when the caret is on it.

## 中文使用说明

建议用单独的测试库体验。下载发布页的插件 ZIP，解压到 `<测试库>/.obsidian/plugins/` 下。检查文件结构，避免多套一层目录。

```text
.obsidian/plugins/tutu-code-block/
├── main.js
├── manifest.json
└── styles.css
```

重新打开测试库，在「设置 → 第三方插件」中启用 TuTu Code Block。建议先停用其他代码块增强插件。

- **插入**　在实时预览下按 Ctrl+P，搜索 TuTu，选择「插入代码块并选择语言」。可以先选中多行文字，也可以从空行开始。已启用核心插件「斜杠命令」时，也可以输入 `/` 搜索命令。
- **编辑**　点块头的语言标签搜索 Java、Shell 或 SQL。点击标题栏直接输入，回车或点击别处保存，Esc 取消，清空后回车可移除标题。光标进入首尾标记行时可直接修改 Markdown。
- **操作**　点击行号切换重点行，点击箭头折叠或展开。复制按钮只复制代码正文，保留缩进。
- **阅读**　点击换行图标切换长行显示方式。桌面端可从代码区右下角拖动高度。切换源码模式可查看笔记实际保存的内容。
- **停用**　关闭插件即可恢复原生编辑。代码正文仍是普通 Markdown，标题和重点行参数会保留在首行。无需转换笔记。

## Updating from 0.1.0

Disable the plugin, replace the three files in the existing plugin folder, reopen the vault and enable the plugin. No note migration is needed. The 0.1.1 preview reserves a separate number column, keeps a single fold control and supports editing titles like `title:Demo`, `title="Demo"` and `title:"Demo"`. Duplicate or incomplete titles are left alone. Use Source mode to inspect such headers.

从 0.1.0 更新时，先停用插件，在原目录覆盖三个文件，重新打开库并启用。无需改写旧笔记。若首行有多个标题或引号不完整，插件会保留原文。

## Markdown and limitations

````md
```java title:"Greeting.java" hl:2
class Greeting {
    String message = "Hello";
}
```
````

- Title and numeric highlights use optional fence metadata. They are saved only after you edit them. Highlights refer to line numbers, so check them after inserting or deleting lines. Other readers may ignore metadata. Folding, wrapping and height are temporary view choices.
- The preview targets ordinary top-level, closed backtick or tilde fences. Unknown languages and special processors such as Mermaid, Dataview and Bases keep their native behavior. Nested lists, quotes, callouts and mixed renderer plugins are outside the preview scope.
- Syntax colors and indentation follow Obsidian. Editing and reading colors may differ. Manual height and wrap controls are limited to Reading view. No code execution, formatting service or independent editor.
- 仅支持普通顶层、已闭合的代码块。高亮按行号保存，增删行后请检查位置。保留原生高亮和缩进，暂不提供代码运行、自动格式化、局部折叠或编辑区独立滚动。移动端及真实客户端交互仍需验证。

## Privacy

No account, network requests, telemetry or external file access. Clipboard access is write-only when you press Copy. Changes go through the active editor. The plugin never executes code.

无需账号，不联网，不采集使用数据，不读取剪贴板。仅主动点击复制时写入剪贴板。

## Development

Use Node.js 24 and npm. Run `npm ci`, `npm run lint`, `npm test` and `npm run build`. Use `npm run dev` for watch mode. The build uses Obsidian's provided CodeMirror packages. Copy only the three runtime files into a test vault.

The public preview has no project license selected yet. See [third-party notices](THIRD-PARTY-NOTICES.md) for the upstream template. Community directory submission is pending.
