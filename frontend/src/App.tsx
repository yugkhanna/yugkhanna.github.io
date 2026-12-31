import { lazy } from "react";
import { Route, Routes } from "react-router";
import { Layout } from "./components/Layout";
import { type Features, fetchFeatures } from "./lib/api";
import { useFetch } from "./lib/useFetch";
import { BlogPage } from "./pages/BlogPage";
import { ConsultingPage } from "./pages/ConsultingPage";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { useWebMcp } from "./webmcp/useWebMcp";

// Loaded on demand, because only posts need the Markdown reader.
const PostPage = lazy(async () => ({
  default: (await import("./pages/PostPage")).PostPage,
}));

/** Also when the answer never comes. */
const noFeatures: Features = {
  agent: false,
  call_prep: false,
  messages: false,
};

export function App() {
  const state = useFetch(fetchFeatures);
  const features = state.status === "ready" ? state.data : noFeatures;
  useWebMcp(features);
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage features={features} />} />
        <Route path="blog" element={<BlogPage />} />
        <Route path="blog/:slug" element={<PostPage />} />
        <Route
          path="consulting"
          element={<ConsultingPage features={features} />}
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
