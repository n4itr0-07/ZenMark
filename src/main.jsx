import React from 'react'
import ReactDOM from 'react-dom/client'
import FocusTimerProvider from './components/FocusTimer.jsx'
import App from './App.jsx'
import './styles/index.css'
import './styles/components.css'
import './styles/markdown.css'
import './styles/alerts.css'
import './styles/shared-viewer.css'
import './styles/workspace.css'
import './styles/motion.css'

import ErrorBoundary from './components/ErrorBoundary.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <FocusTimerProvider>
        <App />
      </FocusTimerProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
