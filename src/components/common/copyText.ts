export type CopyResult = 'copied' | 'selected' | 'failed';

/**
 * Copies text to the clipboard. The clipboard API needs HTTPS or localhost, so over plain HTTP the node's
 * text is selected and copied with execCommand('copy'). That command is deprecated, but every current browser
 * still supports it, and it is the only way to copy from a plain-HTTP page. If it fails, the text stays
 * selected for the browser's own copy.
 */
export async function copyOrSelect(text: string, node: HTMLElement | null): Promise<CopyResult> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      // Fall through to selecting the text
    }
  }
  const selection = window.getSelection();
  if (!node || !selection) return 'failed';
  const range = document.createRange();
  range.selectNodeContents(node);
  selection.removeAllRanges();
  selection.addRange(range);
  try {
    if (document.execCommand('copy')) {
      selection.removeAllRanges();
      return 'copied';
    }
  } catch {
    // Leave the text selected
  }
  return 'selected';
}
