import { useEffect } from 'react'
import Layout from './components/Layout'
import Editor from './components/Editor'
import { useStore } from './store/useStore'

function App() {
  useEffect(() => {
    useStore.getState().initStore()
  }, [])

  return (
    <Layout>
      <Editor />
    </Layout>
  )
}

export default App
