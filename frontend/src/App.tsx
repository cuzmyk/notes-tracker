import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useClearCacheOnSessionChange, useMe } from './api/queries'
import { endSession, useToken } from './api/session'
import { AppHeader } from './components/AppHeader'
import { BoardPage } from './pages/BoardPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'

function App() {
  useClearCacheOnSessionChange()
  const token = useToken()
  const me = useMe(token !== null)

  return (
    <main>
      <AppHeader
        title="Трекер записок"
        userEmail={token ? me.data?.email : undefined}
        onLogout={token ? () => endSession() : undefined}
      />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/"
          element={
            <RequireAuth>
              <BoardPage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </main>
  )
}

/**
 * Защищённый маршрут: без токена — на /login, запомнив, куда шли. Это удобство,
 * а не защита: записки защищает бэк ответом 401. Выход и 401 стирают токен,
 * и этот же маршрут уводит на вход.
 */
function RequireAuth({ children }: { children: ReactNode }) {
  const token = useToken()
  const location = useLocation()
  if (!token) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }
  return children
}

export default App
