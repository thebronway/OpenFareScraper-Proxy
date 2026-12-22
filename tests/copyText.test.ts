import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyOrSelect } from '@/components/common/copyText';

/** Stands in for a plain-HTTP page, where the clipboard API is unavailable. */
function plainHttpPage(execCommand: () => boolean) {
  const selection = { removeAllRanges: vi.fn(), addRange: vi.fn() };
  vi.stubGlobal('window', { isSecureContext: false, getSelection: () => selection });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('document', { createRange: () => ({ selectNodeContents: vi.fn() }), execCommand: vi.fn(execCommand) });
  return selection;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('copyOrSelect', () => {
  it('copies with the clipboard API on a secure page', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('window', { isSecureContext: true });
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyOrSelect('code', null)).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('code');
  });

  it('copies with the copy command over plain HTTP, and clears the selection', async () => {
    const selection = plainHttpPage(() => true);
    expect(await copyOrSelect('code', {} as HTMLElement)).toBe('copied');
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(selection.removeAllRanges).toHaveBeenCalledTimes(2);
  });

  it('leaves the text selected when the copy command fails', async () => {
    plainHttpPage(() => {
      throw new Error('blocked');
    });
    expect(await copyOrSelect('code', {} as HTMLElement)).toBe('selected');
  });
});
