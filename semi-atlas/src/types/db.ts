export type Status = "VERIFIED" | "REPORTED" | "GENERAL" | "CANDIDATE" | "UNKNOWN";
export type Kind = "process" | "equipment" | "module" | "part" | "material" | "raw" | "technology" | "company" | "facility" | "country";

export interface Process { id: string; parent_id: string; level: number; name_ko: string; name_en: string; aliases: string[]; cset_id: string }
export interface EquipmentCategory { id: string; parent_id: string; group: string; name_ko: string; name_en: string; aliases: string[]; process_ids: string[]; cset_id: string; function: string }
export interface Module { id: string; name_ko: string; name_en: string; aliases: string[]; description: string }
export interface PartCategory { id: string; parent_id: string; group: string; name_ko: string; name_en: string; aliases: string[]; module_ids: string[]; consumable: boolean | null }
export interface MaterialCategory { id: string; parent_id: string; group: string; name_ko: string; name_en: string; aliases: string[]; process_ids: string[]; cset_id: string; cross_ref: string }
export interface RawMaterial { id: string; name_ko: string; name_en: string; aliases: string[]; category: string; cross_ref: string }
export interface Technology { id: string; name: string; name_ko: string; aliases: string[]; description: string }
export interface Company {
  id: string; name_ko: string | null; name_en: string | null; aliases: string[]; country: string | null; listed: boolean | null;
  market: string | null; ticker: string | null; dart_corp: string | null; cset_id: string | null; tracks: string[];
  segment: string | null; segment_detail: string | null; identity_status: Status; source_ids: string[];
  website?: string | null; hq?: string | null; evidence?: { url: string; checked: string; what: string }[];
}
export interface EquipmentModel {
  id: string; equipment_category_id: string; company_id: string | null; company_name: string; model_name: string; family: string | null;
  status: Status; source_id: string; source_url: string; checked: string; note: string | null;
}
export interface Facility {
  id: string; company_id: string | null; owner_name: string | null; name: string | null; type: string; country: string | null;
  address: string | null; lat: number; lng: number; status: Status; source_id: string; source_url: string | null; source_label: string | null; operator_name?: string | null;
  link_type?: "curated" | "exact" | "legal_suffix" | "subsidiary_inferred" | "ambiguous" | null; link_status?: Status | null; link_candidates?: string[] | null;
}
export interface Relation {
  id: string; type: string; from: string; to: string; status: Status; source_id: string; checked: string; note: string | null;
  share?: number | null; year?: number | null; cset_id?: string; stage?: string | null;
  evidence_url?: string; evidence_text?: string; evidence_kind?: string; verified_at?: string; license_class?: string; public_ok?: boolean; link_type?: string;
}
export interface MarketStat { id: string; cset_id: string; item_id: string | null; holder_type: "company" | "country" | "other"; holder_id: string; share: number | null; year: number | null; source_id: string }
export interface CsetItem { id: string; name: string; type: string; target_id: string | null; description: string | null; market_size: string | null; year: string | null; note: string | null }
export interface Source { id: string; org: string; title: string; url: string; published: string; collected: string; base_year: string; license: string; collection: string; status: string; note: string; records: number | null; license_class?: string; public_ok?: string }
export interface LogRow { date: string; source_id: string; action: string; result: string; records: string; note: string }
export interface Country { id: string; name_ko: string | null }

export interface DB {
  meta: { name: string; built: string; version: number; profile?: string; excluded_sources?: string[]; counts: Record<string, any>; statuses: Status[] };
  sources: Source[]; collection_log: LogRow[];
  processes: Process[]; equipment_categories: EquipmentCategory[]; equipment_models: EquipmentModel[]; modules: Module[];
  part_categories: PartCategory[]; material_categories: MaterialCategory[]; raw_materials: RawMaterial[]; technologies: Technology[];
  countries: Country[]; companies: Company[]; facilities: Facility[]; relations: Relation[]; market_statistics: MarketStat[]; cset_items: CsetItem[];
}

export interface Entity { id: string; kind: Kind; name: string; sub?: string; aliases: string[]; raw: any }
