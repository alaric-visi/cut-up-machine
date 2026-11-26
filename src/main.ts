// Self-hosted fonts (no request to Google Fonts). Archivo comes with its width axis.
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/special-elite/400.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/400-italic.css';
import '@fontsource/dm-mono/500.css';
import './styles/index.css';

import { createApp } from './ui/app';
import { queryElements } from './ui/dom';

createApp(queryElements());
