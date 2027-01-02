// Fonts for a game. Three kinds can be chosen for its text and its interface:
//
// - The game's own fonts, added by the Fonts dialog (FontsModal.svelte) from Fontsource (Google
//   Fonts and other open source fonts) or from the author's own font files. Each is copied into the game's folder as one file,
//   <id>.font.css: its @font-face rules with the font's files embedded as data: URLs, and its
//   licence in a comment at the top. A game's files are flat and the player turns each into a URL
//   of its own, so a stylesheet couldn't point at font files beside it. The game lists its font
//   files in game.fontfiles, and the player loads them (CoreOutput.aslx's AddFontFiles). From then
//   on the font is an ordinary part of the game: the preview, publishing and qv work offline, and
//   a published game never asks Google for anything. Only adding a font needs the internet.
// - The fonts built into the player (BUILT_IN_FONTS, the themes' fonts), which any game can name.
// - Fonts most computers have (SYSTEM_FONTS).
//
// A font setting is a CSS font-family list, such as 'Literata', Georgia, serif. The player writes
// it into style="" attributes, so family names are quoted with single quotes, never double.
//
// Finding, downloading and reading fonts, and writing @font-face rules, is
// @textadventures/fonts, shared with Squiffy's Fonts dialog (textadventures/editor-kit). What's
// here is Quest Viva's own: the player's fonts, where a game keeps its fonts, and the comment at
// the top of a font's file.

import { get, writable } from "svelte/store";
import {
    article, commentText, cssString, dataUrl, downloadFont, faceFormat, firstFamily, fontFaceRule, fontFamilyIn, fontsourceId,
    type FontCategory, type FontFace, type FontSummary, type FontDetails, type LocalFontFace,
} from "@textadventures/fonts";
import { assets, getAssetText, putAssetText, deleteAssetByKey, addListItem, removeListItem } from "./editor-store";

export {
    type FontCategory, type FontSummary, type FontDetails, type FontFace, type FontFormat, type LocalFontFace, type FontFileInfo,
    DEFAULT_SUBSETS, subsetLabel, fontsourceId, fetchCatalogue, fetchFontDetails, previewUrl,
    fontFamilyIn, firstFamily, FONT_CATEGORIES, FONT_FILE_ACCEPT, readLocalFontFiles,
} from "@textadventures/fonts";

export const FONT_FILE_EXTENSION = ".font.css";
export const FONT_FILES_ATTRIBUTE = "fontfiles";

// A font to choose for the game's text or interface
export interface FontChoice {
    family: string;
    // The i18n key of its name, for one that isn't a font's own name (the system font)
    labelKey?: string;
    // The font-family list to set
    stack: string;
}

// Built into the player: WasmPlayer's wwwroot/fonts, fetched by its scripts/fetch-builtin-fonts.mjs.
// The same lists as EditorCore's FontsManager, and the themes' (CoreThemes.aslx).
export const BUILT_IN_FONTS: FontChoice[] = [
    { family: "Literata", stack: "Literata, Georgia, serif" },
    { family: "Nunito", stack: "Nunito, 'Trebuchet MS', sans-serif" },
    { family: "Courier Prime", stack: "'Courier Prime', 'Courier New', Courier, monospace" },
    { family: "Special Elite", stack: "'Special Elite', 'Courier New', Courier, monospace" },
    { family: "VT323", stack: "VT323, 'Lucida Console', Monaco, monospace" },
];

// The player's interface font when a game doesn't choose one: v2.css's --qv-font-ui
export const SYSTEM_UI_FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

// The interface font's setting for "Same as text font", which Core's InitInterface sends as the
// text font (--qv-font-body)
export const TEXT_FONT = "text";
export const isTextFont = (value: string | null | undefined) => (value ?? "").trim().toLowerCase() === TEXT_FONT;

// The game's text font as the player has it (GetCurrentFontFamily): an older game's web font in
// front of its font, which is Georgia when it has none
export function textFontOf(get: (attribute: string) => string | null): string {
    const base = (get("defaultfont") ?? "").trim() || "Georgia, serif";
    const webFont = (get("defaultwebfont") ?? "").trim();
    return webFont ? `'${webFont}', ${base}` : base;
}

// Fonts most computers have, as EditorCore's FontsManager lists them
export const SYSTEM_FONTS: FontChoice[] = [
    // What the device uses for its own menus and buttons, and the player for its interface
    // (v2.css's --qv-font-ui), so a game's text can match its panes and buttons
    { family: "system-ui", labelKey: "fontPicker.systemFont", stack: SYSTEM_UI_FONT },
    ...[
        "Georgia, serif",
        "'Palatino Linotype', 'Book Antiqua', Palatino, serif",
        "'Times New Roman', Times, serif",
        "Arial, Helvetica, sans-serif",
        "'Arial Black', Gadget, sans-serif",
        "'Comic Sans MS', cursive, sans-serif",
        "Impact, Charcoal, sans-serif",
        "'Lucida Sans Unicode', 'Lucida Grande', sans-serif",
        "Tahoma, Geneva, sans-serif",
        "'Trebuchet MS', Helvetica, sans-serif",
        "Verdana, Geneva, sans-serif",
        "'Courier New', Courier, monospace",
        "'Lucida Console', Monaco, monospace",
    ].map(stack => ({ family: firstFamily(stack), stack })),
];

// Good fonts for reading a game in, offered before the whole list is searched. The fonts built
// into the player aren't here: they can be chosen without adding them.
export const RECOMMENDED_FONTS: { id: string; family: string; category: FontCategory }[] = [
    { id: "source-serif-4", family: "Source Serif 4", category: "serif" },
    { id: "lora", family: "Lora", category: "serif" },
    { id: "eb-garamond", family: "EB Garamond", category: "serif" },
    { id: "crimson-pro", family: "Crimson Pro", category: "serif" },
    { id: "libre-baskerville", family: "Libre Baskerville", category: "serif" },
    { id: "alegreya", family: "Alegreya", category: "serif" },
    { id: "newsreader", family: "Newsreader", category: "serif" },
    { id: "im-fell-english", family: "IM Fell English", category: "serif" },
    { id: "atkinson-hyperlegible", family: "Atkinson Hyperlegible", category: "sans-serif" },
    { id: "source-sans-3", family: "Source Sans 3", category: "sans-serif" },
    { id: "lexend", family: "Lexend", category: "sans-serif" },
    { id: "inter", family: "Inter", category: "sans-serif" },
    { id: "jetbrains-mono", family: "JetBrains Mono", category: "monospace" },
    { id: "press-start-2p", family: "Press Start 2P", category: "display" },
    { id: "cinzel", family: "Cinzel", category: "serif" },
    { id: "uncial-antiqua", family: "Uncial Antiqua", category: "display" },
];

// The fonts to fall back on, for characters the font doesn't have, or while it loads
export function fallbackFor(category: FontCategory): string {
    switch (category) {
    case "sans-serif": return "Arial, Helvetica, sans-serif";
    case "monospace": return "'Courier New', Courier, monospace";
    default: return "Georgia, serif";
    }
}

// A family name quoted for a font-family list. Single quotes: see the top of this file.
export const quoteFamily = (family: string) => cssString(family, "'");

// The font-family list for a font, with fonts to fall back on
export const fontStack = (family: string, category: FontCategory) => `${quoteFamily(family)}, ${fallbackFor(category)}`;

// A font's file: a note of what it is, its licence, and an @font-face rule for each face, with
// the face's file embedded
export function fontFileCss(font: FontSummary, faces: FontFace[], files: Uint8Array[], licence: string | undefined): string {
    const lines = [
        `/* ${font.family}, ${article(font.category)} ${font.category} font from Fontsource: https://fontsource.org/fonts/${font.id}`,
        "   Added by Quest Viva's Fonts dialog, which makes this file: there's no need to edit it.",
        ...(licence
            ? [`   Its licence${font.license ? ` (${font.license})` : ""}, which has to stay with the font:`, "", commentText(licence)]
            : [`   Its licence${font.license ? ` is ${font.license}` : " is on that page"}.`]),
        "*/",
        "",
    ];
    for (const [i, face] of faces.entries()) {
        const format = faceFormat(face);
        lines.push(fontFaceRule({ ...face, family: font.family, url: dataUrl(files[i], format), format }, "'"));
    }
    return lines.join("\n");
}

// The kind of font a file this file made is for, from its first line, so it can fall back on a
// font of the same kind
export function categoryIn(css: string): FontCategory | undefined {
    return /^\/\* .+?, an? ([\w-]+) font (?:from Fontsource|from the author's own files)/.exec(css)?.[1];
}

// ── Fonts from the author's own files ────────────────────────────────────────

// The file for a font added from the author's own files
export function localFontFileCss(family: string, category: FontCategory, faces: LocalFontFace[]): string {
    const lines = [
        `/* ${commentText(family)}, ${article(category)} ${category} font from the author's own files: ${commentText(faces.map(f => f.name).join(", "))}`,
        "   Added by Quest Viva's Fonts dialog, which makes this file: there's no need to edit it.",
        "*/",
        "",
    ];
    for (const face of faces) {
        lines.push(fontFaceRule({ family, style: face.style, weight: face.weight, url: dataUrl(face.bytes, face.format), format: face.format }, "'"));
    }
    return lines.join("\n");
}

// The game's file for a font added from the author's own files
export const localFontFile = (family: string) => `${fontsourceId(family) || "font"}${FONT_FILE_EXTENSION}`;

// Adds a font from the author's own files to the game, as one file, and lists it in
// game.fontfiles. Returns the file.
export async function addLocalFont(gameKey: string, listed: string | null, family: string, category: FontCategory,
    faces: LocalFontFace[]): Promise<string> {
    const file = localFontFile(family);
    await putAssetText(file, localFontFileCss(family, category, faces), "text/css");
    listFontFile(gameKey, listed, file);
    return file;
}

function listFontFile(gameKey: string, listed: string | null, file: string) {
    if (listedFontFiles(listed).some(f => f.file === file)) return;
    const result = addListItem(gameKey, FONT_FILES_ATTRIBUTE, file);
    if (result !== "ok") throw new Error(result);
}

// ── The game's own fonts ─────────────────────────────────────────────────────

export interface GameFont extends FontChoice {
    // Its file in the game's folder
    file: string;
    category: FontCategory;
    // Whether game.fontfiles lists it, so the player loads it
    listed: boolean;
}

// The game's font files and the fonts in them, kept up to date with the game's files. Each one is
// also loaded into the editor's own page, for the font pickers and previews to show it in.
export const gameFonts = writable<GameFont[]>([]);

// Whether the Fonts dialog is open. The Fonts button opens it, and so does a font picker's
// Add fonts… choice.
export const fontsDialogOpen = writable(false);

// The font files the game lists, from game.fontfiles as the editor gives it (a list's JSON)
export function listedFontFiles(value: string | null): { key: string; file: string }[] {
    if (!value) return [];
    try {
        const items = JSON.parse(value) as { key: string; value: string }[];
        return Array.isArray(items) ? items.map(i => ({ key: i.key, file: i.value })) : [];
    } catch {
        return [];
    }
}

const loadedCss = new Map<string, string>();

function loadIntoPage(file: string, css: string) {
    if (loadedCss.get(file) === css) return;
    loadedCss.set(file, css);
    let style = document.head.querySelector<HTMLStyleElement>(`style[data-game-font="${CSS.escape(file)}"]`);
    if (!style) {
        style = document.createElement("style");
        style.dataset.gameFont = file;
        document.head.append(style);
    }
    style.textContent = css;
}

function unloadFromPage(file: string) {
    loadedCss.delete(file);
    document.head.querySelector(`style[data-game-font="${CSS.escape(file)}"]`)?.remove();
}

let refreshing: Promise<void> = Promise.resolve();

// Reads the game's font files again. listed is game.fontfiles' value.
export function refreshGameFonts(listed: string | null): Promise<void> {
    refreshing = refreshing.then(async () => {
        const files = get(assets).map(a => a.key).filter(key => key.toLowerCase().endsWith(FONT_FILE_EXTENSION)).sort();
        const listedFiles = new Set(listedFontFiles(listed).map(f => f.file));
        const fonts: GameFont[] = [];
        for (const file of files) {
            const css = await getAssetText(file);
            const family = css ? fontFamilyIn(css) : undefined;
            if (!css || !family) continue;
            loadIntoPage(file, css);
            const category = categoryIn(css) ?? "serif";
            fonts.push({ file, family, category, stack: fontStack(family, category), listed: listedFiles.has(file) });
        }
        for (const file of [...loadedCss.keys()]) {
            if (!files.includes(file)) unloadFromPage(file);
        }
        gameFonts.set(fonts);
    });
    return refreshing;
}

// Downloads a font into the game, as one file, and lists it in game.fontfiles. Returns the file.
export async function addFont(gameKey: string, listed: string | null, font: FontDetails, subsets: string[],
    onprogress?: (done: number, total: number) => void): Promise<string> {
    const { faces, files, licence } = await downloadFont(font, subsets, onprogress);

    // Everything's downloaded, so nothing changes in the game unless the whole font can be added
    const file = `${font.id}${FONT_FILE_EXTENSION}`;
    await putAssetText(file, fontFileCss(font, faces, files, licence), "text/css");
    listFontFile(gameKey, listed, file);
    return file;
}

// Lists a font file in game.fontfiles, so the player loads it
export function listFont(gameKey: string, font: GameFont): string {
    return addListItem(gameKey, FONT_FILES_ATTRIBUTE, font.file);
}

// Takes a font out of the game: its file, and from game.fontfiles
export async function removeFont(gameKey: string, listed: string | null, font: GameFont) {
    const item = listedFontFiles(listed).find(f => f.file === font.file);
    if (item) {
        const result = removeListItem(gameKey, FONT_FILES_ATTRIBUTE, item.key);
        if (result !== "ok") throw new Error(result);
    }
    await deleteAssetByKey(font.file);
}

// The font a font setting is for, among the ones the editor knows of
export function findFont(stack: string, fonts: GameFont[]): { kind: "game" | "builtin" | "system"; font: FontChoice } | null {
    const family = firstFamily(stack).toLowerCase();
    if (!family) return null;
    const game = fonts.find(f => f.family.toLowerCase() === family);
    if (game) return { kind: "game", font: game };
    const builtIn = BUILT_IN_FONTS.find(f => f.family.toLowerCase() === family);
    if (builtIn) return { kind: "builtin", font: builtIn };
    const system = SYSTEM_FONTS.find(f => f.stack === stack.trim());
    return system ? { kind: "system", font: system } : null;
}
