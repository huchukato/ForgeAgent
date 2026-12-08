import { createContext, useContext } from "react";

export type Lang = "it" | "en";

export const LangContext = createContext<Lang>("it");

export function resolveLang(pref: string | undefined): Lang {
  if (pref === "it" || pref === "en") return pref;
  return typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("it") ? "it" : "en";
}

export function makeT(lang: Lang) {
  return (it: string, en?: string, ...args: (string | number)[]) => {
    let s = lang === "en" && en !== undefined ? en : it;
    args.forEach((a, i) => { s = s.split(`{${i}}`).join(String(a)); });
    return s;
  };
}

export function useT() {
  return makeT(useContext(LangContext));
}
