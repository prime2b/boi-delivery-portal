import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/nunito';
import './styles/tokens.css';
import './styles/base.css';
import favicon from './assets/icone.webp';
import App from './App';

const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
if (link) { link.type = 'image/webp'; link.href = favicon; }

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
