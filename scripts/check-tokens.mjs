// Fails when a stylesheet uses a raw colour instead of a token from src/styles/tokens.css,
// so the palette stays in one place and both themes stay complete.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const STYLES = 'src/styles';
const RAW_COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|light-dark)\(|(?<![\w-])(?:white|black)(?![\w-])/gi;

const offences = [];
for (const file of readdirSync(STYLES).filter((f) => f.endsWith('.css') && f !== 'tokens.css')) {
  const text = readFileSync(join(STYLES, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  text.split('\n').forEach((line, i) => {
    for (const match of line.matchAll(RAW_COLOUR)) offences.push(`${file}:${i + 1}  ${match[0]}  →  ${line.trim()}`);
  });
}

if (offences.length > 0) {
  console.error('Raw colours outside tokens.css (use a var(--color-…) token):\n' + offences.map((o) => '  ' + o).join('\n'));
  process.exit(1);
}
console.log('✓ Tokens: no raw colours outside tokens.css');
