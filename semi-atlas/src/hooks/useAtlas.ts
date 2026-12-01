import { createContext, useContext } from "react";
import type { Atlas } from "../services/db";

export const AtlasContext = createContext<Atlas | null>(null);
export function useAtlas(): Atlas {
  const a = useContext(AtlasContext);
  if (!a) throw new Error("Atlas not loaded");
  return a;
}
