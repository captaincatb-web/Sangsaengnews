// world-atlas(Natural Earth 110m, ISC) TopoJSON → public/data/geo/world.json (GeoJSON). 지도 배경용
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { feature } from "topojson-client";
const topo = JSON.parse(readFileSync(new URL("../../node_modules/world-atlas/countries-110m.json", import.meta.url)));
const geo = feature(topo, topo.objects.countries);
mkdirSync(new URL("../../public/data/geo/", import.meta.url), { recursive: true });
writeFileSync(new URL("../../public/data/geo/world.json", import.meta.url), JSON.stringify(geo));
console.log(`world.json: ${geo.features.length} countries`);
