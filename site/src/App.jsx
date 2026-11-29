import { lazy, Suspense, useEffect, useState } from "react";
import { Link, Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence, MotionConfig } from "framer-motion";
import ScrollToTop from "./components/ScrollToTop";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import { content } from "./data/content";
import { ContentContext } from "./data/contentContext";

const Admin = lazy(() => import("./admin/Admin.jsx"));
const About = lazy(() => import("./pages/About"));
const Fees = lazy(() => import("./pages/Fees"));
const InstrumentPage = lazy(() => import("./pages/InstrumentPage"));
const Offer = lazy(() => import("./pages/Offer"));
const Contact = lazy(() => import("./pages/Contact"));
const Jobs = lazy(() => import("./pages/Jobs"));
const Aktuelles = lazy(() => import("./pages/Aktuelles"));
const JeKits = lazy(() => import("./pages/JeKits"));
const Kunst = lazy(() => import("./pages/Kunst"));
const Standorte = lazy(() => import("./pages/Standorte"));
const AGB = lazy(() => import("./pages/AGB"));
const Impressum = lazy(() => import("./pages/Impressum"));
const Datenschutz = lazy(() => import("./pages/Datenschutz"));
const Musikunterricht = lazy(() => import("./pages/Musikunterricht"));

const PublicSite = () => {
  const location = useLocation();

  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <AnimatePresence>
        <ScrollToTop />
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="start" element={<Home />} />
            <Route path="about" element={<About />} />
            <Route path="standorte" element={<Standorte />} />
            <Route path="offer" element={<Offer />} />
            <Route path="angebot" element={<Offer />} />
            <Route path="musikunterricht" element={<Musikunterricht />} />
            <Route path="offer/:name" element={<InstrumentPage />} />
            <Route path="fees" element={<Fees />} />
            <Route path="aktuelles" element={<Aktuelles />} />
            <Route path="jekits" element={<JeKits />} />
            <Route path="kunst" element={<Kunst />} />
            <Route path="contact" element={<Contact />} />
            <Route path="jobs" element={<Jobs />} />
            <Route path="agb" element={<AGB />} />
            <Route path="impressum" element={<Impressum />} />
            <Route path="datenschutz" element={<Datenschutz />} />
          </Route>
        </Routes>
      </AnimatePresence>
    </MotionConfig>
  );
};

function PublicContent({ preview }) {
  const [state, setState] = useState({ status: "loading" });
  const { pathname } = useLocation();

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const endpoint = preview ? "/api/cms/preview" : "/api/cms/content";
    const timer = setTimeout(() => controller.abort(), preview ? 8000 : 2500);

    async function loadContent() {
      try {
        const response = await fetch(endpoint, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`Content HTTP ${response.status}`);
        const { content: snapshot } = await response.json();
        const sections = ["header", "hero", "pages", "offer", "fees", "contact", "footer", "legal", "instruments"];
        if (!Array.isArray(snapshot?.categories) || sections.some((name) => !snapshot[name])) {
          throw new Error("Invalid content response");
        }
        if (!cancelled) setState({ status: "ready", snapshot });
      } catch {
        if (cancelled) return;
        setState(preview ? { status: "denied" } : { status: "ready", snapshot: content });
      } finally {
        clearTimeout(timer);
      }
    }

    loadContent();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [preview]);

  if (state.status === "loading") {
    return <div className="min-h-screen bg-paper" role="status" aria-label="Seite wird geladen" />;
  }

  if (state.status === "denied") {
    return (
      <main className="min-h-screen bg-paper p-8 text-ink">
        <h1 className="mb-4 text-2xl font-outfit font-bold">Vorschau nicht verfügbar</h1>
        <p className="mb-4">Öffnen Sie die Vorschau über den angemeldeten Verwaltungsbereich.</p>
        <Link to="/admin" className="mr-6 underline">Zur Verwaltung</Link>
        <Link to={pathname} className="underline">Zur veröffentlichten Seite</Link>
      </main>
    );
  }

  return (
    <ContentContext.Provider value={state.snapshot}>
      <PublicSite />
    </ContentContext.Provider>
  );
}

function PublicEntry() {
  const location = useLocation();
  const preview = new URLSearchParams(location.search).get("cms-preview") === "1";
  return <PublicContent key={String(preview)} preview={preview} />;
}

const App = () => (
  <Routes>
    <Route path="/admin/*" element={(
      <Suspense fallback={<div className="min-h-screen bg-paper" role="status" aria-label="Verwaltung wird geladen" />}>
        <Admin />
      </Suspense>
    )} />
    <Route path="*" element={<PublicEntry />} />
  </Routes>
);

export default App;
