// App — entry point do frontend SyloCRM.
//
// Renders the BrowserRouter + AppRouter.
// In dev: ?showcase=1 renders the design system component showcase.

import { ToastProvider } from '@sylocrm/ui'
import { BrowserRouter } from 'react-router-dom'
import { CelebrationHost } from './components/celebration'
import { AppRouter } from './router'
import { Showcase } from './showcase/Showcase'

function App() {
  // In dev: ?showcase=1 renders the design system showcase
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('showcase')) {
    return <Showcase />
  }

  return (
    <ToastProvider>
      <BrowserRouter>
        <AppRouter />
      </BrowserRouter>
      {/* Confete de parabéns (lead Ganho) — web e /m */}
      <CelebrationHost />
    </ToastProvider>
  )
}

export default App
