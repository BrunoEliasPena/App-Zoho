import React from 'react';
import ReactDOM from 'react-dom/client';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import App from './App';
import { HostContextProvider } from './context/HostContext';

const theme = createTheme({
  palette: { primary: { main: '#1976d2' } },
  typography: { fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' },
});

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <HostContextProvider>
        <App />
      </HostContextProvider>
    </ThemeProvider>
  </React.StrictMode>
);
