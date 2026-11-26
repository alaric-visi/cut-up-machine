import { describe, expect, it } from 'vitest';
import { checkFile, isMarkdownFile, MAX_FILE_BYTES, plainFromMarkdown } from '../src/core/text-file';
import { describeShape } from '../src/ui/shape-view';
import { DEFAULT_SHAPE } from '../src/core/shape';

describe('checkFile', () => {
  it('opens text and Markdown, by type or by name', () => {
    expect(checkFile({ name: 'a.txt', type: 'text/plain', size: 10 })).toBeNull();
    expect(checkFile({ name: 'notes.md', type: '', size: 10 })).toBeNull();
    expect(checkFile({ name: 'x', type: 'text/csv', size: 10 })).toBeNull();
  });

  it('refuses other files and very large ones', () => {
    expect(checkFile({ name: 'a.pdf', type: 'application/pdf', size: 10 })).toBe('not-text');
    expect(checkFile({ name: 'a.txt', type: 'text/plain', size: MAX_FILE_BYTES + 1 })).toBe('too-large');
  });

  it('knows Markdown', () => {
    expect(isMarkdownFile({ name: 'README.MD', type: '' })).toBe(true);
    expect(isMarkdownFile({ name: 'a.txt', type: 'text/plain' })).toBe(false);
  });
});

describe('plainFromMarkdown', () => {
  it('keeps the words and drops the markup', () => {
    const md = [
      '---',
      'title: x',
      '---',
      '# The *Soft* Machine',
      '',
      '> Cut **the** word lines',
      '- one [link](http://x.y) and ![alt](p.png)',
      '1. `code` and ~~gone~~ _here_',
      '',
      '---',
      '```js',
      'let words = 1;',
      '```',
    ].join('\n');
    expect(plainFromMarkdown(md)).toBe(
      ['The Soft Machine', '', 'Cut the word lines', 'one link and alt', 'code and gone here', '', 'let words = 1;'].join('\n'),
    );
  });

  it('leaves snake_case and lone asterisks alone', () => {
    expect(plainFromMarkdown('snake_case_name and 2 * 3')).toBe('snake_case_name and 2 * 3');
  });
});

describe('describeShape', () => {
  it('reads "As cut" for the defaults, and lists only what changed', () => {
    expect(describeShape(DEFAULT_SHAPE)).toBe('As cut');
    expect(describeShape({ ...DEFAULT_SHAPE, minLine: 3, maxLine: 3, stanza: 4, maxLines: 1, letterCase: 'upper', lipogram: 'e' })).toBe(
      '3 words a line, quatrains, first 1 line, upper case, no “e”',
    );
  });
});
