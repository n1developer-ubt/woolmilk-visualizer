import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { OpenFolderPage } from "./routes/OpenFolderPage";
import { ExperimentListPage } from "./routes/ExperimentListPage";
import { ExperimentDetailPage } from "./routes/ExperimentDetailPage";
import { IterationDetailPage } from "./routes/IterationDetailPage";
import { ThroughputChartsPage } from "./routes/ThroughputChartsPage";
import { ConfigBuilderPage } from "./routes/ConfigBuilderPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<OpenFolderPage />} />
          <Route path="experiments" element={<ExperimentListPage />} />
          <Route path="experiments/:expDir" element={<ExperimentDetailPage />} />
          <Route path="experiments/:expDir/:itr" element={<IterationDetailPage />} />
          <Route path="charts" element={<ThroughputChartsPage />} />
          <Route path="config" element={<ConfigBuilderPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
