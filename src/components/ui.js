import { icons, createElement } from "lucide";
export const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
export const icon = (s) => (s ? createElement(icons[s]).outerHTML : "");
export const button = (id, s = "", txt = "", tip = txt, active = false) =>
  `<button data-act="${id}" title="${tip}" aria-label="${tip}" class="${active ? "on" : ""}">${icon(s)}${txt}</button>`;
export const select = (key, list, value) =>
  `<select aria-label="${key}" data-change="${key}">${list.map((x, i) => `<option value="${i}" ${i == value ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
export const range = (n) => Array.from({ length: n }, (_, i) => i);
