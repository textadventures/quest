import { PUBLIC_APPSHELL_VERSION } from "$app/env/public";
import { get, writable } from "svelte/store";
import { locale } from "./i18n";
import { isElectron } from "./runtime";

export interface CatalogGame {
    id: string;
    name: string;
    author: string | null;
    cover: string | null;
    thumbnail: string | null;
    rating: number;
    isGamebook: boolean;
    language: string;
}

export interface CatalogCategory {
    title: string;
    // Tag slug for paging this category via fetchCategory — null for the
    // curated homepage-style sections (Latest Games, Random Picks, etc.),
    // which aren't a single browsable tag (see ApiController.Catalog).
    slug: string | null;
    games: CatalogGame[];
}

export interface CategoryPage {
    title: string;
    games: CatalogGame[];
    totalCount: number;
    page: number;
    pageCount: number;
}

export interface SearchResults {
    games: CatalogGame[];
    totalCount: number;
    page: number;
    pageCount: number;
}

// Present only for Electron clients running an outdated build (see
// ApiController.Catalog on textadventures.co.uk, which compares client.Version
// against the latest tagged GitHub release) — web builds are static-redeployed
// on every release and are always current, so this is always null there.
export interface UpdateInfo {
    latestVersion: string;
    url: string;
}

export interface GameDetails {
    id: string;
    name: string;
    description: string | null;
    tags: string[];
    author: string | null;
    rating: number;
    reviewCount: number;
    cover: string | null;
    thumbnail: string | null;
    publishedDate: string;
    url: string;
    isGamebook: boolean;
    language: string;
}

// Display name for a game's ISO language code, in the app's own language (e.g. "de" is
// "German" in English and "Deutsch" in German), falling back to the raw code if the runtime
// can't resolve it (Intl.DisplayNames is broadly supported, but not guaranteed for every
// code the server sends).
export function languageName(code: string): string {
    try {
        return new Intl.DisplayNames([get(locale)], { type: "language" }).of(code) ?? code;
    } catch {
        return code;
    }
}

const SITE_ROOT = "https://textadventures.co.uk";
const API_ROOT = `${SITE_ROOT}/api`;

// textadventures.co.uk's form for reporting a game to its moderators. It takes the game's
// public ID (GameDetails.id), and anyone can use it without logging in.
export function reportGameUrl(id: string): string {
    return `${SITE_ROOT}/report/game/${encodeURIComponent(id)}`;
}

// The highest ASL version this build's WasmPlayer can load — must track the
// `Versions` dictionary in src/Engine/GameLoader/GameLoader.cs (currently maxing
// out at 620); bump this alongside any Engine change that adds a new version.
const MAX_ASL_VERSION = 620;

// Attached to catalog/details requests as analytics metadata (see ClientInfo
// on textadventures.co.uk's ApiController). source/platform are free strings,
// not enums, so future iOS/Android clients can self-report without a server
// change — platform isn't populated yet (see electron-types.d.ts).
function clientInfoParams(): URLSearchParams {
    const params = new URLSearchParams();
    params.set("source", isElectron() ? "electron" : "web");
    if (PUBLIC_APPSHELL_VERSION) params.set("version", PUBLIC_APPSHELL_VERSION);
    const platform = window.electronApp?.platform;
    if (platform) params.set("platform", platform);
    const arch = window.electronApp?.arch;
    if (arch) params.set("arch", arch);
    return params;
}

export interface CatalogResult {
    categories: CatalogCategory[];
    update: UpdateInfo | null;
}

// The newest release, when this desktop build is older (see UpdateInfo).
// Every catalog fetch sets it, and the layout shows UpdateBanner from it, so
// the banner is on Create and game pages too, not just on Play.
export const availableUpdate = writable<UpdateInfo | null>(null);

// A fetch already under way is shared, so the layout's update check and the
// Play tab's catalog don't make two requests when the app starts on Play. It
// isn't kept once it settles: the Play tab fetches afresh each time it opens.
let catalogInFlight: Promise<CatalogResult> | null = null;

export function fetchCatalog(): Promise<CatalogResult> {
    catalogInFlight ??= fetchCatalogFromServer().finally(() => { catalogInFlight = null; });
    return catalogInFlight;
}

async function fetchCatalogFromServer(): Promise<CatalogResult> {
    const params = clientInfoParams();
    params.set("maxAslVersion", String(MAX_ASL_VERSION));
    const response = await fetch(`${API_ROOT}/Catalog?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json() as { categories: CatalogCategory[]; update: UpdateInfo | null };
    const update = data.update ?? null;
    availableUpdate.set(update);
    return { categories: data.categories, update };
}

export async function fetchGameDetails(id: string): Promise<GameDetails> {
    const response = await fetch(`${API_ROOT}/GameDetails/${encodeURIComponent(id)}?${clientInfoParams()}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json() as GameDetails;
}

// Paginated browsing for a single category (tag) — `slug` is a CatalogCategory's
// `slug` as returned by fetchCatalog. Mirrors ApiController.Category.
export async function fetchCategory(slug: string, page: number): Promise<CategoryPage> {
    const params = clientInfoParams();
    params.set("maxAslVersion", String(MAX_ASL_VERSION));
    params.set("category", slug);
    params.set("page", String(page));
    const response = await fetch(`${API_ROOT}/Category?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json() as CategoryPage;
}

// Free-text search (with category:/platform:/language: operators, same syntax
// as the website's own search) for the Play tab's search box. Mirrors
// ApiController.Search.
export async function searchGames(query: string, page: number): Promise<SearchResults> {
    const params = clientInfoParams();
    params.set("maxAslVersion", String(MAX_ASL_VERSION));
    params.set("q", query);
    params.set("page", String(page));
    const response = await fetch(`${API_ROOT}/Search?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json() as SearchResults;
}
