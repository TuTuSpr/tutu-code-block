# TuTu Code Block

**English** · [简体中文](./README.zh-CN.md)

TuTu Code Block is an **Obsidian plugin for working with code blocks**. Give each block a title, fold long snippets, copy just the code, or move a whole block to another note with its title intact.

**Moving from Yuque or Feishu (Lark)?** The controls will feel familiar. Edit the title and fold the code on the left. Choose a language, toggle line wrapping, and copy code on the right. Standard code blocks in your Markdown exports work as they are.

![HelloWorld.java in Live Preview, with the Java language selector, line wrap toggle, and copy button on the right.](./docs/hello-world.png)

## Features

### Block titles and code folding

In **Live Preview**, hover over the header to reveal the title field and toolbar.

- **Create a block.** Start on a blank line or select text, then run **Insert code block with language** from the command palette. To change the language later, click its name at the top right.
- **Edit the title.** Click the title field, type a filename or description, and press Enter.
- **Fold the code.** Click the arrow on the left to show just the header. Click again to expand the block.

![The folded block keeps the filename and toolbar on a single line.](./docs/fold-code.png)

To see just the code, click the small arrow at the bottom center of the header. Click it again to bring the header back.

### Copy code or move a whole block

- **Copy just the code.** Click the copy button at the top right. You get the original indentation without the title, line numbers, or Markdown fences.
- **Move a whole block.** Click the space between the title field and the language. When the block turns purple, press `Ctrl+X`, then press `Ctrl+V` on a blank line at the destination. The title, language, and line highlights move with the code.
- **Duplicate a block.** Press `Ctrl+C` with the whole block selected to keep the original. On Mac, use `⌘` instead of `Ctrl`.

![A purple outline around both the header and the code shows the entire block is selected.](./docs/select-block.png)

### Block height, line wrapping, and highlights

- **Resize a block.** Drag the bottom handle up to scroll and edit within a shorter block. Double-click the handle to restore full height.
- **Wrap long lines.** Switch between wrapping and horizontal scrolling for each block independently.
- **Highlight lines.** Click a line number to highlight the line. Click again to clear it.

## Your notes, devices, and privacy

- **Plain Markdown.** Installing the plugin or opening a note leaves your existing code untouched. Folding, wrapping, and resizing never change the file. Titles and line highlights you add are saved on the opening fence. They stay there after uninstalling, and you can still read and edit the code.
- **Supported blocks.** The plugin works with standard top-level code blocks. Blocks nested in lists or quotes, unrecognized languages, and special blocks such as Mermaid, Dataview, and Bases keep their usual behavior.
- **Desktop and mobile.** On a phone, drag to resize, swipe to scroll, or tap **Select code** to select the contents. Touch gestures have been tested in simulation. Testing on physical iOS and Android devices is pending.
- **Offline use.** Once installed, the plugin works without an account or internet connection. It does not upload your notes or code, execute code, or collect usage data.

## Installation

Free for personal and internal business use. Requires Obsidian 1.16.0 or later.

1. Open **Settings → Community plugins**. If Restricted Mode is on, select **Turn on community plugins**.
2. Select **Browse** and search for **TuTu Code Block**.
3. Select **Install**, then **Enable**.

[Report an issue](https://github.com/TuTuSpr/tutu-code-block/issues) · [License](https://github.com/TuTuSpr/tutu-code-block/blob/main/LICENSE) · [Third-party notices](https://github.com/TuTuSpr/tutu-code-block/blob/main/THIRD-PARTY-NOTICES.md) · © 2026 [James Zhang](https://github.com/TuTuSpr)
