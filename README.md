# TuTu Code Block

Use a compact toolbar in Obsidian Live Preview to choose a language, name a code block, fold it or copy just its contents. Click a line number to highlight the line. Notes remain Markdown.

**0.2.13 · Preview · Obsidian 1.16.0+**  
[中文使用说明](#中文使用说明) · [Releases](https://github.com/TuTuSpr/tutu-code-block/releases) · [Example note](Example.md)

## Try it

1. Use a separate test vault. Extract the plugin ZIP into `<vault>/.obsidian/plugins/`. The folder `tutu-code-block` should directly contain `main.js`, `manifest.json` and `styles.css`. GitHub's source archive is for developers.
2. Reopen the vault and enable **TuTu Code Block** in **Settings → Community plugins**. Keep other code block enhancers off while testing.
3. In Live Preview, use the command palette to run **TuTu Code Block: Insert code block with language**. Select text first to wrap it, or start on an empty line. You can also use Obsidian's built-in slash commands.
4. Click a language to change it. Edit the title in place. The field starts at about one third of the block width and grows as you type, up to the available space. Press Enter or click away to save, Escape to cancel, or clear it to remove it. Click the arrow to fold. Click a line number to toggle its highlight. Copy excludes the header, line numbers and Markdown fences.
   Hover over the header to see the outline of the editable title field. Click the empty space between the title field and the language in Live Preview to select the complete Markdown block, even when folded. Use Ctrl/Cmd+C or X, then Ctrl/Cmd+V on an empty line. This includes both fences, language, title and highlights. After pasting an entire block on an empty line, type at the end of its code or on line 1 if empty. The copy button still copies only the code.

5. Wrap is on by default. Turn it off for a horizontal scrollbar on long lines, or swipe within the block on mobile. The header and line numbers stay in place. Use Ctrl+A (Cmd+A on macOS) in the code, or tap Select code in the mobile app. Copy writes to the clipboard without changing the selection.
6. On desktop, hover over a block or edit its contents to reveal tools. Hover over its header to hide it using the small center arrow. Hover over the code again to restore the header with the down arrow. Mobile controls stay visible. Touchscreen computers keep the compact desktop layout. A folded block keeps its header so you can reopen it.
7. In Reading view, resize a tall block using the lower corner on desktop. Switch to Source mode to see the underlying Markdown. In Live Preview the closing fence stays hidden, including during selection and keyboard navigation.
8. Tap anywhere in the empty body to type on line 1. The extra space around the line keeps the caret at normal size. Adjacent blocks retain their spacing. A paragraph directly next to a block gets a visual gap without adding blank lines to the note. Click below a final block to continue writing outside it. If the note ends on the closing fence, this click creates one undoable newline.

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
- **编辑**　点块头的语言标签搜索 Java、Shell 或 SQL。鼠标悬停在标题栏时，细框会标出标题输入范围。点击框内编辑标题，点击框外的空白处选中整块。输入框默认约占块宽的三分之一，随标题变长扩展，窄屏优先保留操作按钮。回车或点击别处保存，Esc 取消，清空后回车可移除标题。实时预览隐藏首尾标记，修改原始标记请切换到源码模式。
- **空块与间距**　空块显示第 1 行，点正文区域的上下留白也可输入。光标与普通代码行对齐。相邻代码块间距保持不变，紧邻文字时在上下留出间距。已有空行时不叠加，不为排版写入空行。
- **文末续写**　点代码块内底边回到代码末行。点末块下方的编辑区可在块外续写。若结束标记就是文档结尾，这次点击会新增一个可撤销的换行。
- **操作**　点击行号切换重点行，点击箭头折叠或展开，光标移到其他段落时仍可操作标题栏。复制按钮只复制代码正文，保留缩进。
- **换行**　实时预览和阅读视图默认开启自动换行。按换行图标可单独关闭，长行可在块内拖动滚动条，手机可横滑。行号和标题栏保持在原位，宽度跟随所在编辑栏。
- **隐藏标题栏**　桌面端在鼠标移入代码块或编辑正文时显示工具，移出且失焦后只保留标题和折叠箭头。鼠标移到标题栏时，点击下沿中央的小箭头可隐藏整栏。移回代码区，点顶部下箭头恢复。移动端保留可直接点按的大按钮，带触摸屏的电脑仍用桌面布局。仅对当前视图里的这个块生效，不写入笔记。折叠时保留标题栏，方便展开。
- **移动或复制整块**　在实时预览中，单击标题输入框与语言之间的空白处。整块出现主题色边框和浅色背景后，按 Ctrl+X 剪切或 Ctrl+C 复制，再到目标空行按 Ctrl+V 粘贴（Mac 使用 Cmd）。可直接选中已折叠的块。首尾标记、语言、标题、高亮参数和代码一起移动，视图状态不随剪贴板迁移。粘贴整块后光标落在正文末尾，空块可直接从第 1 行输入。
- **全选**　光标在代码正文时按 Ctrl+A（Mac 用 Cmd+A）可选中整块正文，方便替换。移动端还提供全选按钮。普通段落保留系统全选。
- **记忆**　折叠状态按设备、库和笔记保存。不会改动正文或在设备之间同步折叠偏好。重命名文件、外部调整位置或改写代码后可能需重新折叠。
- **阅读**　点击换行图标切换长行显示方式。桌面端可从代码区右下角拖动高度。切换源码模式可查看笔记实际保存的内容。
- **停用**　关闭插件即可恢复原生编辑。代码正文仍是普通 Markdown，标题和重点行参数会保留在首行。无需转换笔记。

## Updating

Disable TuTu Code Block, replace the three runtime files in its folder, reopen the vault and enable the plugin. Old notes need no conversion.

升级前停用插件，覆盖同名目录内的三个运行文件，重开库并启用。旧笔记不需要迁移。安装包不包含第三方高亮器。

## Markdown and limitations

````md
```java title:"Greeting.java" hl:2
class Greeting {
    String message = "Hello";
}
```
````

- Title and numeric highlights use optional fence metadata. They are saved only after you edit them. Highlights refer to line numbers, so check them after inserting or deleting lines. Other readers may ignore metadata. Wrap and resize are temporary view choices. Fold state is stored per device and vault, keyed by note path, line and a content fingerprint. Renames and external edits may reset it.
- The preview targets ordinary top-level, closed backtick or tilde fences. Unknown languages and special processors such as Mermaid, Dataview and Bases keep their native behavior. Nested lists, quotes, callouts and mixed renderer plugins are outside the preview scope.
- Syntax colors and indentation follow Obsidian. Editing and reading colors may differ. Manual height adjustment is limited to desktop Reading view. When Vue has no native tokens in Reading view, blocks up to 100,000 UTF-16 code units use the available Vue or markup grammar from Obsidian’s Prism. Vue expressions may have limited coloring. No code execution, formatting service or independent editor.
- 仅支持普通顶层、已闭合的代码块。高亮按行号保存，增删行后请检查位置。保留原生高亮和缩进，暂不提供代码运行、自动格式化或局部折叠。阅读视图下，若 Vue 没有原生着色且长度不超过 10 万个 UTF-16 代码单元，插件会尝试使用内置 Prism 的 Vue 或标记语言语法补色，模板表达式可能仅部分着色。手机真机兼容性待验证。

## Privacy

No account, network requests, telemetry or external file access. Clipboard access is write-only when you press Copy. Changes go through the active editor. The plugin never executes code. Fold preferences use vault-local storage, without storing a copy of the code.

无需账号，不联网，不采集使用数据，不读取剪贴板。仅主动点击复制时写入剪贴板。

## Development

Use Node.js 24 and npm. Run `npm ci`, `npm run lint`, `npm test` and `npm run build`. Use `npm run dev` for watch mode. The build uses Obsidian's provided CodeMirror packages. Copy only the three runtime files into a test vault.

See the [release checklist](QA.md) for the feature baseline and repeatable manual checks.

The public preview has no project license selected yet. See [third-party notices](THIRD-PARTY-NOTICES.md) for the upstream template. Community directory submission is pending.
