import { Route, Routes } from 'react-router-dom'
import Landing from './Landing.jsx'
import Genie from './Genie.jsx'

export default function App() {
  return <Routes><Route path="/" element={<Landing />} /><Route path="/genie" element={<Genie />} /></Routes>
}
