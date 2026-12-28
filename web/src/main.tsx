// The fonts are served by the site itself, so no visit is reported to anyone else.
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/rajdhani/600.css'
import '@fontsource/rajdhani/700.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import { adminRoutes } from './admin/AdminLayout'
import Footer from './Footer'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
import PublicList from './pages/PublicList'
import SharedList from './pages/SharedList'
import './theme.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/lists/:id" element={<PublicList />} />
        <Route path="/l/:token" element={<SharedList />} />
        {adminRoutes}
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
    </BrowserRouter>
  </StrictMode>,
)
