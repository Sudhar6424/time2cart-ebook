import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { Spinner } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Explore from './pages/Explore.jsx';
import Categories from './pages/Categories.jsx';
import BookDetails from './pages/BookDetails.jsx';
import Plans from './pages/Plans.jsx';
import { About, Contact, NotFound } from './pages/Static.jsx';
import Access from './pages/Access.jsx';

const Reader = lazy(() => import('./pages/Reader.jsx'));
const Library = lazy(() => import('./library/Library.jsx'));
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));

export default function App() {
  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <Routes>
        {/* The admin panel lives on its own URL and is never linked from the public site */}
        <Route path="/admin/*" element={<AdminApp />} />
        <Route path="/read/:id" element={<Reader />} />
        <Route path="/access/:token" element={<Access />} />
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="explore" element={<Explore />} />
          <Route path="categories" element={<Categories />} />
          <Route path="books/:id" element={<BookDetails />} />
          <Route path="plans" element={<Plans />} />
          <Route path="about" element={<About />} />
          <Route path="contact" element={<Contact />} />
          <Route path="library/*" element={<Library />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
