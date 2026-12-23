import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AppProvider } from './store';
import App from './App';
import Feedback from './Feedback';
import '@fontsource-variable/figtree';
import './styles.css';
import './install'; // must load early to catch the browser's install prompt

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AppProvider>
      <App />
      <Feedback />
    </AppProvider>
  </BrowserRouter>,
);
