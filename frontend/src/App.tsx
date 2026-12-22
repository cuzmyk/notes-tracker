import { AppHeader } from './components/AppHeader'
import { BoardPage } from './pages/BoardPage'

function App() {
  return (
    <main>
      <AppHeader title="Трекер записок" />
      <BoardPage />
    </main>
  )
}

export default App
