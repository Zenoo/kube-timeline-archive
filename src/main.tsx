import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@mui/material/styles';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/dm-sans/latin-700.css';
import '@fontsource/space-grotesk/latin-600.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { App } from './App';
import { archiveTheme } from './muiTheme';

const root = document.getElementById('root');

if (root) {
  createRoot(root).render(
    <ThemeProvider theme={archiveTheme}>
      <App />
    </ThemeProvider>,
  );
}
