import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyTheme, savedTheme } from './shared.jsx'

applyTheme(savedTheme()) // before the first paint, so a chosen mode never flashes the other one

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
