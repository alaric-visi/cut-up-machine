/**
 * Reading texts from files. Plain text comes in as it is; Markdown loses its markup, so a
 * cut-up of a README is a cut-up of its words, not of its hashes and asterisks.
 */

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** Past this many words a text still cuts quickly, but the result is long to draw. */
export const LARGE_TEXT_WORDS = 50_000;

export type FileProblem = 'not-text' | 'too-large';

const TEXT_EXTENSIONS = /\.(txt|text|md|markdown|mdown)$/i;
const MARKDOWN_EXTENSIONS = /\.(md|markdown|mdown)$/i;

/** Whether a file can be opened, from its name, type and size. */
export function checkFile(file: { name: string; type: string; size: number }): FileProblem | null {
  const isText = file.type.startsWith('text/') || TEXT_EXTENSIONS.test(file.name);
  if (!isText) return 'not-text';
  if (file.size > MAX_FILE_BYTES) return 'too-large';
  return null;
}

export const isMarkdownFile = (file: { name: string; type: string }) =>
  file.type === 'text/markdown' || MARKDOWN_EXTENSIONS.test(file.name);

/** Markdown to its words: headings, emphasis, links, images, code fences, quotes and list markers go. */
export function plainFromMarkdown(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, '\n')
    .replace(/^---\n[\s\S]*?\n---\n/, '') // front matter
    .replace(/^(```|~~~)[^\n]*\n([\s\S]*?)^\1[^\n]*$/gm, '$2') // fenced code: keep the words inside
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // images: alt text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links: their text
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/^[ \t]{0,3}\[[^\]]+\]:[ \t]+\S+.*$/gm, '') // link definitions
    .replace(/<[^>\n]+>/g, '') // inline HTML tags
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '') // headings
    .replace(/^[ \t]{0,3}>[ \t]?/gm, '') // block quotes
    .replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/gm, '') // list markers
    .replace(/^[ \t]{0,3}(?:[-*_][ \t]*){3,}$/gm, '') // rules
    .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '$1')
    .replace(/(?<!\w)__(\S(?:.*?\S)?)__(?!\w)/g, '$1')
    .replace(/\*(\S(?:.*?\S)?)\*/g, '$1')
    .replace(/(?<!\w)_(\S(?:.*?\S)?)_(?!\w)/g, '$1')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
