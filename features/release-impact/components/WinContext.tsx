"use client";

import { createContext, useContext } from "react";
import type { Win } from "../types";

/**
 * The page's "24 ghante / 7 din" choice, for every section below it (owner, 2026-12-06: the chips changed one card and
 * nothing else, so pressing them looked like a toy). A section picks the headline reading of its own KPI pair with
 * [byWin]; an id the answer does not carry falls back to the 24 ghante one, never to nothing.
 */
export const WinContext = createContext<Win>("24h");

export const useWin = (): Win => useContext(WinContext);

/** "g1" -> "g1_24h" or "g1_7d"; the same for any KPI id that exists in both readings. */
export const byWin = (base: string, win: Win): string => `${base}_${win}`;
