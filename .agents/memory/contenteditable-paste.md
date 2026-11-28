---
name: ContentEditable insertion checks
description: Browser editing command behavior relevant to paste handling in the letter editor.
---

In headless Chromium, `document.execCommand('insertText', false, text)` can update a contentEditable element while returning `false`.

**Why:** Treating the return value alone as failure can leave the letter changed while the Free paste allowance remains unused.

**How to apply:** For editor insertion and paste counting, verify the resulting DOM change (and account for replacement with identical selected text) rather than relying solely on the command's boolean return. Keep clipboard text in RAM only.
