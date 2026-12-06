// Voix pour l'oral en langues : lecture à voix haute avec le bon accent, et écoute de l'élève.
// - Android : synthèse et reconnaissance vocales natives du téléphone (voix Google, hors ligne pour la lecture si la langue est installée).
// - Navigateur : Web Speech API (Chrome, Edge, Safari ; la reconnaissance vocale demande Chrome ou Edge).
import { Capacitor } from "@capacitor/core";

// Langue de chaque matière, avec l'accent visé (britannique, d'Espagne, d'Italie, d'Allemagne).
export const LANGUES = {
  Anglais: { code: "en-GB", nom: "anglais", drapeau: "EN" },
  Espagnol: { code: "es-ES", nom: "espagnol", drapeau: "ES" },
  Italien: { code: "it-IT", nom: "italien", drapeau: "IT" },
  Allemand: { code: "de-DE", nom: "allemand", drapeau: "DE" },
  LLCER: { code: "en-GB", nom: "anglais", drapeau: "EN" },
  "Portugais": { code: "pt-PT", nom: "portugais" },
  "Chinois": { code: "zh-CN", nom: "chinois", alphabet: true },
  "Arabe": { code: "ar-SA", nom: "arabe", alphabet: true },
  "Russe": { code: "ru-RU", nom: "russe", alphabet: true },
  "Japonais": { code: "ja-JP", nom: "japonais", alphabet: true },
  "Néerlandais": { code: "nl-NL", nom: "néerlandais" },
  "Hébreu": { code: "he-IL", nom: "hébreu", alphabet: true },
  "Polonais": { code: "pl-PL", nom: "polonais" },
  "Turc": { code: "tr-TR", nom: "turc" },
  "Grec moderne": { code: "el-GR", nom: "grec moderne", alphabet: true },
  "Breton": { code: "br-FR", nom: "breton" },
  "Basque": { code: "eu-ES", nom: "basque" },
  "Catalan": { code: "ca-ES", nom: "catalan" },
  "Corse": { code: "co-FR", nom: "corse" },
  "Occitan": { code: "oc-FR", nom: "occitan" },
};
export const langueDe = (matiere) => LANGUES[matiere] || null;

const natif = () => Capacitor.isNativePlatform();
const nettoyer = (t) => String(t || "").replace(/[*_#>`]/g, "").replace(/\s+/g, " ").trim();

// ---------- Lecture à voix haute ----------
let voixWeb = [];
function chargerVoixWeb() {
  if (typeof speechSynthesis === "undefined") return;
  voixWeb = speechSynthesis.getVoices();
}
if (typeof speechSynthesis !== "undefined") {
  chargerVoixWeb();
  speechSynthesis.onvoiceschanged = chargerVoixWeb;
}
function meilleureVoix(code) {
  const [langue] = code.split("-");
  const candidates = voixWeb.filter((v) => v.lang?.replace("_", "-").toLowerCase().startsWith(langue));
  // Accent exact d'abord (en-GB plutôt qu'en-US), voix « naturelles » de Google ou Microsoft en priorité.
  const score = (v) => (v.lang.replace("_", "-").toLowerCase() === code.toLowerCase() ? 4 : 0) + (/google|natural|neural|online/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  return candidates.sort((a, b) => score(b) - score(a))[0] || null;
}

export function lectureDisponible() {
  return natif() || typeof speechSynthesis !== "undefined";
}

/** Lit un texte avec l'accent de la langue. lent = 0,7 × la vitesse normale (pour répéter). */
export async function parler(texte, code, { lent = false } = {}) {
  const t = nettoyer(texte);
  if (!t) return;
  if (natif()) {
    const { TextToSpeech } = await import("@capacitor-community/text-to-speech");
    await TextToSpeech.stop().catch(() => {});
    return TextToSpeech.speak({ text: t, lang: code, rate: lent ? 0.7 : 0.95, pitch: 1, volume: 1, category: "playback" });
  }
  if (typeof speechSynthesis === "undefined") throw new Error("La lecture à voix haute n'est pas disponible dans ce navigateur.");
  speechSynthesis.cancel();
  return new Promise((res, rej) => {
    const u = new SpeechSynthesisUtterance(t);
    u.lang = code;
    const v = meilleureVoix(code);
    if (v) u.voice = v;
    u.rate = lent ? 0.7 : 0.95;
    u.onend = () => res();
    u.onerror = (e) => (e.error === "interrupted" || e.error === "canceled" ? res() : rej(new Error("Lecture impossible : " + e.error)));
    speechSynthesis.speak(u);
  });
}
export async function arreterLecture() {
  if (natif()) {
    const { TextToSpeech } = await import("@capacitor-community/text-to-speech");
    return TextToSpeech.stop().catch(() => {});
  }
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

/** La voix de cette langue est-elle installée ? (sinon : accent approximatif) */
export async function voixInstallee(code) {
  try {
    if (natif()) {
      const { TextToSpeech } = await import("@capacitor-community/text-to-speech");
      return (await TextToSpeech.isLanguageSupported({ lang: code })).supported;
    }
    chargerVoixWeb();
    return !!meilleureVoix(code);
  } catch {
    return false;
  }
}

// ---------- Écoute de l'élève ----------
const ReconnaissanceWeb = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const ecouteDisponible = () => natif() || !!ReconnaissanceWeb;

/** Écoute l'élève et renvoie ce qu'il a dit (texte), dans la langue demandée. */
export async function ecouter(code) {
  if (natif()) {
    const { SpeechRecognition } = await import("@capacitor-community/speech-recognition");
    const { available } = await SpeechRecognition.available();
    if (!available) throw new Error("La reconnaissance vocale n'est pas disponible sur ce téléphone (application Google requise).");
    let perm = await SpeechRecognition.checkPermissions();
    if (perm.speechRecognition !== "granted") perm = await SpeechRecognition.requestPermissions();
    if (perm.speechRecognition !== "granted") throw new Error("Autorise le micro pour Révizz dans les réglages du téléphone.");
    const r = await SpeechRecognition.start({ language: code, maxResults: 3, prompt: "Parle maintenant…", partialResults: false, popup: true });
    return r?.matches?.[0] || "";
  }
  if (!ReconnaissanceWeb) throw new Error("La reconnaissance vocale demande Chrome ou Edge. Tu peux écrire ta réponse à la place.");
  return new Promise((res, rej) => {
    const rec = new ReconnaissanceWeb();
    rec.lang = code;
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    let fini = false;
    rec.onresult = (e) => {
      fini = true;
      res(e.results[0]?.[0]?.transcript || "");
    };
    rec.onerror = (e) => {
      fini = true;
      rej(new Error(e.error === "not-allowed" ? "Autorise le micro pour ce site." : e.error === "no-speech" ? "Je n'ai rien entendu. Réessaie en parlant plus près du micro." : "Écoute impossible : " + e.error));
    };
    rec.onend = () => !fini && res("");
    rec.start();
  });
}

/**
 * Compare ce que l'élève a dit avec la phrase à répéter : pourcentage de mots reconnus, mots manqués.
 * Indulgent : ignore la casse, les accents et la ponctuation.
 */
export function comparer(attendu, dit) {
  const sansEspaces = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/.test(attendu); // chinois, japonais : on compare caractère par caractère
  const mots = (t) => {
    const propre = nettoyer(t)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\p{L}\p{N}' ]/gu, " ");
    return sansEspaces ? [...propre.replace(/\s+/g, "")] : propre.split(/\s+/).filter(Boolean);
  };
  const a = mots(attendu), d = mots(dit);
  const restants = [...d];
  const manques = [];
  for (const m of a) {
    const i = restants.indexOf(m);
    if (i >= 0) restants.splice(i, 1);
    else manques.push(m);
  }
  const score = a.length ? Math.round(((a.length - manques.length) / a.length) * 100) : 0;
  return { score, manques };
}
