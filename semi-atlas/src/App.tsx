import { useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { AtlasContext } from "./hooks/useAtlas";
import { loadAtlas, type Atlas } from "./services/db";
import { AppLayout } from "./layouts/AppLayout";
import Overview from "./pages/Overview";
import EquipmentParts from "./pages/EquipmentParts";
import Materials from "./pages/Materials";
import Companies from "./pages/Companies";
import CompanyDetail from "./pages/CompanyDetail";
import SupplyNetwork from "./pages/SupplyNetwork";
import GlobalMap from "./pages/GlobalMap";
import TechnologyAtlas from "./pages/TechnologyAtlas";
import Risk from "./pages/Risk";
import DataSources from "./pages/DataSources";
import SearchPage from "./pages/Search";
import ItemDetail from "./pages/ItemDetail";

export default function App() {
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { loadAtlas().then(setAtlas).catch((e) => setErr(String(e))); }, []);
  if (err) return <div className="p-8 text-red-700">데이터를 불러오지 못했습니다: {err}. <code>npm run data</code> 실행 여부를 확인하세요.</div>;
  if (!atlas) return <div className="grid min-h-[60vh] place-items-center text-slate-500" aria-busy="true">SEMI ATLAS 데이터 불러오는 중…</div>;
  return (
    <AtlasContext.Provider value={atlas}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Overview />} />
          <Route path="equipment" element={<EquipmentParts />} />
          <Route path="materials" element={<Materials />} />
          <Route path="companies" element={<Companies />} />
          <Route path="companies/:id" element={<CompanyDetail />} />
          <Route path="network" element={<SupplyNetwork />} />
          <Route path="map" element={<GlobalMap />} />
          <Route path="technology" element={<TechnologyAtlas />} />
          <Route path="risk" element={<Risk />} />
          <Route path="sources" element={<DataSources />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="item/:id" element={<ItemDetail />} />
          <Route path="*" element={<div className="muted">페이지가 없습니다.</div>} />
        </Route>
      </Routes>
    </AtlasContext.Provider>
  );
}
