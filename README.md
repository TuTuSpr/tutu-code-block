# TuTu Code Block

**English** · [简体中文](./README.zh-CN.md)  |  [Download](https://github.com/TuTuSpr/tutu-code-block/releases/latest) · [Report an issue](https://github.com/TuTuSpr/tutu-code-block/issues)

Give each snippet a name, mark the lines you care about, and move the whole example without dragging across dozens of lines. TuTu Code Block works in Obsidian’s Live Preview and keeps your code in Markdown.

![Three blocks in the test editor. The SQL title is editable and line 2 is highlighted.](./docs/code-blocks.png)

**Free for personal and internal business use** · Obsidian 1.16.0+ · Works offline

## Try it in a minute

1. In Live Preview, select a few lines of text or start on a blank line. Open the command palette and run **TuTu Code Block: Insert code block with language**. Search for SQL, Java, Shell or another language.
2. Click the title field and name the block. Press Enter or click away to save. Press Esc to cancel, or clear the field to remove the title.
3. Click a line number to highlight it. Click again to clear it. Use the left arrow to fold the block and keep the title visible.

Already have fenced code blocks? Open the note in Live Preview. Hover over a header to see the title field and the actions available for that block.

## Copy the code or move the example

| What you need | How to do it |
| --- | --- |
| Paste code into a terminal or IDE | Click **Copy code**. You get just the code, with indentation preserved. |
| Replace the contents | Put the caret inside the block and press **Ctrl+A**. The title and Markdown fences stay in place. On mobile, tap **Select code**. |
| Move everything, even when folded | Click the **empty space in the header** between the title field and the language. The entire block is highlighted. Cut with **Ctrl+X** or copy with **Ctrl+C**, then paste with **Ctrl+V** on a blank line. |

Use **Cmd** on macOS. Moving a block keeps its language, title and line highlights. To continue writing after the final block, click below it. If the note ends at the closing fence, this adds one undoable newline.

## Make long examples easier to read

- **Language and line numbers.** Click the language to change it. The picker has 25 choices, including plain text. Wrapped lines keep a single line number.
- **Wrap per block.** Turn wrapping off for wide queries or logs. Scroll horizontally or swipe on mobile. The title and line numbers stay in place.
- **Hide the header.** Hover over an expanded block’s header and click the small center arrow at the bottom. Hover over the code to reveal the restore arrow. Mobile controls are visible without hovering.
- **Reading view.** Fold, wrap and copy snippets. On desktop, drag the lower corner of a tall block to resize it.
- **Source mode.** Inspect or edit the original Markdown at any time.

## What gets saved

````markdown
```sql title:"Active users" hl:2
SELECT id, name
FROM users
WHERE active = 1;
```
````

The optional `title` and `hl` fields live on the opening fence. Highlights refer to line numbers, so check them after inserting or deleting lines. Other readers may ignore these fields. Disabling the plugin leaves the code and its metadata in the note.

Folds are remembered locally by device, vault and note. Renaming a note or moving a block may reset them. Wrapping, header visibility and resizing are view preferences. They never add formatting to your Markdown.

## Installation

- **Community plugins.** When available in your directory, search for **TuTu Code Block** under **Settings → Community plugins**, then install and enable it.
- **Manual.** Download the plugin ZIP from [Releases](https://github.com/TuTuSpr/tutu-code-block/releases/latest). Extract it under `.obsidian/plugins/` in your vault. The folder `tutu-code-block` should directly contain `main.js`, `manifest.json` and `styles.css`. Reopen the vault and enable the plugin. For a manual update, disable it first and replace these three files.

The interface follows Obsidian’s language setting, with Simplified Chinese for Chinese locales and English otherwise. Mobile controls have been tested in simulation. Native iOS and Android verification is still pending.

## Compatibility and privacy

Use closed, top-level Markdown fences made of backticks or tildes. Unknown languages and special blocks such as Mermaid, Dataview and Bases retain their native handling. Nested lists, quotes and callouts are outside the supported scope. If two plugins modify the same block, try disabling the other enhancer first.

Syntax colors and indentation follow the host. Editing and Reading views may differ. For Vue blocks without native tokens in Reading view, the plugin tries the built-in Vue or markup grammar up to 100,000 UTF-16 code units. Expressions may be partially colored.

No account, network requests, analytics or code execution. The copy button writes to the clipboard. The plugin does not read the clipboard or access files outside the vault.

## Development and license

Use Node.js 24 and run `npm ci`, `npm run lint`, `npm test` and `npm run build`. Use `npm run dev` for watch mode. See the [release checklist](./QA.md) and [example note](./Example.md).

© 2026 [James Zhang](https://github.com/TuTuSpr). Source available under the **[Apache License 2.0 with Commons Clause 1.0](./LICENSE)**. The terms apply together. You may use and modify the plugin under those terms. They do not grant permission to sell the software as defined in the Commons Clause, including lightly rebranded copies. See [NOTICE](./NOTICE) and [third-party notices](./THIRD-PARTY-NOTICES.md).
