// Makes the store version of the member app from ../index.html.
// The app itself stays in one place. This only swaps the parts that make sense in a browser but not in a store app.
// Every swap must match exactly once, so a change to index.html that breaks one stops the build instead of slipping through.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const LIVE = "https://baythannunb.github.io/mentality-club/";
const here = p => new URL(p, import.meta.url);

export const SWAPS = [
  ["web app manifest", `<link rel="manifest" href="manifest.webmanifest">\n`, ""],
  // the club's own chalk font is bundled and used everywhere, so nothing is fetched from Google
  ["Google Fonts", /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\n<link rel="preconnect"[^\n]*\n<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^\n]*\n/g, ""],
  // new versions come from the store, and a saved copy would hide them
  ["offline copy", /^if \(!PREVIEW && "serviceWorker" in navigator[^\n]*register\("sw\.js"\)[^\n]*\n/gm, ""],
  ["update button", `text: "Check for updates"`, `text: "Refresh club content"`],
  ["update message", `"You're up to date (" + APP_VERSION + "). Club content refreshed."`, `"Club content refreshed."`],
  ["add to Home Screen hint", `if (F("install_hint")) app.append(`, `if (false) app.append(`],
  // browser notifications don't exist inside a store app. Store notifications need Apple and Google accounts first
  ["notifications card", `pushCard("member", [["replies", "Replies from the organisers"]], chatRpc), org`, `org`],
  ["check-in privacy note", `Clearing your browser data will remove it.`, `Deleting the app will remove it.`],
  // these pages stay on the website
  ["password reset address", `APP_URL = location.origin + location.pathname;`, `APP_URL = "${LIVE}";`],
  ["organiser app link", `h("a", { href: "admin/", text: "admin app" })`, `h("a", { href: "${LIVE}admin/", target: "_blank", rel: "noopener", text: "admin app" })`],
];

export function convert(html) {
  for (const [name, from, to] of SWAPS) {
    const n = html.split(from).length - 1;
    if (n !== 1) throw new Error(`"${name}" should match once in index.html but matched ${n} times. Update build.mjs to fit the new code.`);
    html = html.replace(from, () => to);
  }
  return html;
}

if (import.meta.main) {
  const html = convert(readFileSync(here("../index.html"), "utf8"));
  rmSync(here("www"), { recursive: true, force: true });
  mkdirSync(here("www"));
  writeFileSync(here("www/index.html"), html);
  for (const f of ["img", "version.json", "icon-180.png", "icon-192.png"]) cpSync(here("../" + f), here("www/" + f), { recursive: true });
  console.log("Built www/ from index.html");
}
