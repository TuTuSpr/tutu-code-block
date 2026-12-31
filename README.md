# TuTu Code Block

**English** · [简体中文](./README.zh-CN.md)

TuTu Code Block is an **Obsidian plugin for reading, editing, and organizing code blocks**. Name your snippets, highlight key lines, and shrink long blocks so you can edit code while keeping your notes in view.

![Named Java, SQL, and Shell blocks in one note. A key line in the Active users query is highlighted.](./docs/code-blocks.png)

## What you can do

- **Find the right snippet.** Add a title, choose a language for syntax highlighting, and click a line number to highlight it. Click again to clear it.
- **Choose what stays visible.** Fold the code to show just the title, or hide the header to show just the code. Switch between line wrapping and horizontal scrolling for each block.
- **Copy or move code.** Copy just the code with its indentation intact, or cut and paste the entire block with its title, language, and highlights.
- **Resize long blocks.** Drag the bottom handle up to scroll inside a block. Keep editing at that height in Live Preview. Resizing also works in Reading view.

![Six visible lines of an order query, with a scrollbar on the right and a purple resize handle at the bottom center.](./docs/resize.png)

## Your notes, devices, and privacy

- **Plain Markdown.** Installing the plugin or viewing a note leaves existing blocks untouched. Adding a title or line highlights stores those details on the opening fence. They remain if you disable the plugin, and you can still read and edit your code. Folding, wrapping, and resizing never change the file.
- **Desktop and mobile.** On a phone, drag the handle, swipe inside the block, or tap **Select code**. Touch interactions have been tested in simulation. Testing on physical iOS and Android devices is still pending.
- **Fully offline.** No account required. The plugin does not upload or run your code or collect usage data.

## Install and use

Open **Settings → Community plugins → Browse** in Obsidian. Search for **TuTu Code Block**, then install and enable it. Requires Obsidian 1.16.0 or later. The interface follows Obsidian’s language setting and supports English and Simplified Chinese.

Open an existing note in **Live Preview** to use its code blocks. To create one, place the cursor on a blank line or select some text, then run **Insert code block with language** from the command palette.

| Goal | Action |
| --- | --- |
| Edit a title or change the language | Click the title field on the left and press Enter to save. Click the language name on the right to change it. |
| Copy or replace just the code | Click the copy button at the top right. To replace the code, press Ctrl+A inside the block and paste. |
| Move the entire block | Click the empty space between the title field and the language. When the block turns purple, press Ctrl+X and paste on a blank line with Ctrl+V. |
| Restore full height | Double-click the bottom handle or drag down to the full height of the code. Height applies only to the current view. |

On macOS, use Cmd in place of Ctrl.

## Compatibility

Standard top-level fenced code blocks work in Markdown notes, including exports from Yuque and Feishu. Blocks nested in lists, quotes, or callouts, unrecognized languages, and special blocks such as Mermaid, Dataview, and Bases keep their usual behavior.

[Manual download](https://github.com/TuTuSpr/tutu-code-block/releases/latest) · [Report an issue](https://github.com/TuTuSpr/tutu-code-block/issues) · [Third-party notices](./THIRD-PARTY-NOTICES.md)

Free for personal and internal business use. Source available under the [Apache License 2.0 with Commons Clause 1.0](./LICENSE). © 2026 [James Zhang](https://github.com/TuTuSpr)
