import { app } from "electron";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { LocalChat, LocalChatInfo } from "../src/shared/types.js";

const PATH = path.join(app.getPath("userData"), "chats.json");
let cache: LocalChat[] | null = null;

const load = (): LocalChat[] => {
  if (cache) return cache;
  try { cache = JSON.parse(fs.readFileSync(PATH, "utf8")) as LocalChat[]; }
  catch { cache = []; }
  return cache;
};
const persist = () => fs.writeFileSync(PATH, JSON.stringify(cache ?? [], null, 2));

export const list = (): LocalChatInfo[] =>
  load().map(({ messages: _m, ...info }) => info).sort((a, b) => b.updatedAt - a.updatedAt);

export const get = (id: string): LocalChat | null =>
  load().find((c) => c.id === id) ?? null;

export const upsert = (chat: LocalChat): LocalChat => {
  const all = load();
  const i = all.findIndex((c) => c.id === chat.id);
  if (i >= 0) all[i] = chat; else all.push(chat);
  persist();
  return chat;
};

export const remove = (id: string) => {
  cache = load().filter((c) => c.id !== id);
  persist();
};

export const newId = () => crypto.randomUUID();
