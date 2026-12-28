// アプリとして入れる（PWA のインストール）。まだ入れていないときだけ、上の帯にボタンを出す。
//  - Chrome・Edge など: ブラウザが beforeinstallprompt を出したら、ボタンからそのままインストールの確認を開く
//  - Safari（iPhone・iPad・Mac）: その仕組みがないので、ボタンからブラウザのメニューでの手順を案内する
//  - アプリとして開いているとき、入れ終えたとき、file: で開いたときは出さない
import { t } from "./i18n";

type Prompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
export type InstallWay = "prompt" | "ios" | "mac" | null;

let deferred: Prompt | null = null;
let installed = false;
const subs = new Set<() => void>();
const changed = () => { for (const f of subs) f(); };

const standalone = () =>
  ["standalone", "minimal-ui", "fullscreen", "window-controls-overlay"].some(m => matchMedia(`(display-mode: ${m})`).matches)
  || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const ua = navigator.userAgent;
const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const macSafari = !ios && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua);

/** 今の入れ方。入れられない・もう入っているときは null */
export function installWay(): InstallWay {
  if (installed || location.protocol === "file:" || standalone()) return null;
  if (deferred) return "prompt";
  if (ios) return "ios";
  if (macSafari) return "mac";
  return null;
}

export function onInstallChange(f: () => void) { subs.add(f); }

addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e as Prompt; changed(); });
addEventListener("appinstalled", () => { installed = true; deferred = null; changed(); });
matchMedia("(display-mode: standalone)").addEventListener("change", changed);

/** ボタンを押したとき。確認を開くか、手順を anchor の下に出す */
export async function install(anchor?: HTMLElement) {
  const way = installWay();
  if (way === "prompt" && deferred) {
    const p = deferred;
    deferred = null; // 確認は 1 回しか開けない。断られたら、ブラウザがまた出すまでボタンは隠す
    await p.prompt();
    const { outcome } = await p.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    if (outcome === "accepted") installed = true;
    changed();
  } else if (way === "ios" || way === "mac") {
    if (document.getElementById("install-guide")) closeGuide(); else showGuide(way, anchor);
  }
}

function showGuide(way: "ios" | "mac", anchor?: HTMLElement) {
  closeGuide();
  const el = document.createElement("div");
  el.id = "install-guide"; el.className = "pop-menu install-guide"; el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", t("アプリとしてインストール"));
  const p = document.createElement("p");
  p.textContent = way === "ios"
    ? t("共有ボタンから「ホーム画面に追加」を選ぶと、アプリとして開けます")
    : t("メニューバーの「ファイル」から「Dockに追加」を選ぶと、アプリとして開けます");
  el.append(p);
  document.body.append(el);
  const r = anchor?.getBoundingClientRect();
  el.style.right = `${Math.max(16, innerWidth - (r?.right ?? innerWidth - 16))}px`;
  el.style.top = `${(r?.bottom ?? 56) + 6}px`;
  setTimeout(() => {
    addEventListener("pointerdown", function off(e) {
      if ((e.target as HTMLElement).closest("#install-guide, #install")) return;
      closeGuide(); removeEventListener("pointerdown", off);
    });
  }, 0);
}
const closeGuide = () => document.getElementById("install-guide")?.remove();
addEventListener("keydown", e => { if (e.key === "Escape") closeGuide(); });
