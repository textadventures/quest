<script lang="ts">
    import { onMount } from "svelte";
    import { get } from "svelte/store";
    import { goto } from "$app/navigation";
    import { page } from "$app/state";
    import { base } from "#lib/base-path.js";
    import { openGame, loadingStatus, lastOpenGameError, lastFailedGameBytes } from "#lib/editor-store.js";
    import NewGameDialog from "#components/NewGameDialog.svelte";
    import { confirmDialog, chooseDialog } from "#lib/confirm.js";
    import { hasFSA, openDirectory, loadFileFromDirectory } from "#lib/filesystem/browser-adapter.js";
    import {
        openElectronFile, loadElectronFile,
        listRecentGames, removeRecentGame, showItemInFolder, FileNotFoundError, describeElectronError,
    } from "#lib/filesystem/electron-adapter.js";
    import type { RecentGame } from "#lib/filesystem/electron-adapter.js";
    import { isElectron } from "#lib/runtime.js";
    import { pickFile } from "#lib/filesystem/file-picker.js";
    import {
        listLocalDrafts, loadLocalDraft, deleteLocalDraft, createLocalDraftFromFile,
        createLocalDraftFromZipEntry, markDraftBackedUp, draftNeedsBackup, backupZipName,
    } from "#lib/filesystem/local-adapter.js";
    import type { LocalDraftSummary, ZipEntries, DraftClashChoice } from "#lib/filesystem/local-adapter.js";
    import { isDraftOpenElsewhere } from "#lib/filesystem/draft-lock.js";
    import { triggerDownload } from "#lib/filesystem/download.js";
    import { zipSync } from "fflate";
    import FolderOpen from "@lucide/svelte/icons/folder-open";
    import Trash2 from "@lucide/svelte/icons/trash-2";
    import Download from "@lucide/svelte/icons/download";
    import FilePlus from "@lucide/svelte/icons/file-plus";
    import FileUp from "@lucide/svelte/icons/file-up";
    import X from "@lucide/svelte/icons/x";
    import { t } from "#lib/i18n/index.js";
    import { DOCS_TUTORIAL_URL, DOCS_DOWNLOAD_URL } from "#lib/docs-links.js";
    import { checkBrowserStorage } from "#lib/filesystem/storage-check.js";
    import { docsExampleUrl, docsExampleFilename } from "#lib/docs-example-url.js";
    import { textAdventuresGame } from "#lib/textadventures-game-url.js";

    // Electron always uses window.electronApp (Node fs via IPC), never FSA —
    // its Chromium supports showDirectoryPicker, but docs/electron-desktop-app.md
    // flags known parity bugs there (missing persistent permissions, broken
    // directory iteration). Checked once; doesn't change during the session.
    const isElectronApp = isElectron();
    // FSA folder access (Open game folder / Save to folder) is offered as a
    // secondary option on capable browsers — OPFS local drafts are the default
    // everywhere else so trying the editor doesn't start with a "give this
    // website access to a folder" prompt.
    const canUseFSA = !isElectronApp && hasFSA();

    let loading = $state(false);
    let error = $state<string | null>(null);

    // Set when a directory (FSA) or an imported zip (local drafts) contained
    // multiple .aslx files — pendingFiles holds the names to choose from
    // either way. Electron has no equivalent case: openElectronFile() picks
    // one exact file directly, no folder-then-disambiguate step.
    let pendingDir = $state<FileSystemDirectoryHandle | null>(null);
    let pendingZip = $state<ZipEntries | null>(null);
    // The idSeed (local-adapter.ts) for whichever game is chosen from pendingZip
    let pendingIdSeed: string | undefined;
    let pendingFiles = $state<string[]>([]);

    // Local drafts (OPFS) — every non-Electron browser, regardless of FSA support.
    let drafts = $state<LocalDraftSummary[]>([]);
    const isSafari = typeof navigator !== "undefined" && /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

    // Set when the browser won't let us use OPFS at all (private window, cookies
    // blocked, a privacy add-on — see storage-check.ts). Every local-draft action
    // would fail with the browser's own error, so the page swaps them for one
    // notice instead. Null until the check resolves, and always null in Electron.
    let storageBlockedDetail = $state<string | null>(null);

    async function refreshDrafts() {
        if (isElectronApp) return;
        const check = await checkBrowserStorage();
        if (!check.ok) {
            storageBlockedDetail = check.detail;
            return;
        }
        drafts = (await listLocalDrafts()).sort((a, b) => b.lastModified - a.lastModified);
    }
    void refreshDrafts();
    // Blocked storage and no folder access either (Firefox, Safari): nothing on
    // this page can open or create a game, so it shows only the notice.
    const nothingToOpen = $derived(storageBlockedDetail !== null && !canUseFSA);

    // Recently opened/created/saved-as game folders (Electron only — tracked
    // by electron-adapter.ts on every successful load/create/saveAs).
    let recentGames = $state<RecentGame[]>([]);

    async function refreshRecentGames() {
        if (!isElectron()) return;
        recentGames = await listRecentGames();
    }
    void refreshRecentGames();

    // Recent-list changes that originate outside this page (the native
    // "Clear Recent" menu item) have no other way to reach an already-mounted
    // /open page — the page's own Remove button updates recentGames directly
    // and doesn't rely on this.
    onMount(() => {
        if (!isElectron()) return;
        return window.electronApp!.recent.onChanged(() => void refreshRecentGames());
    });

    // Electron's File > Open Game… menu item (see +layout.svelte's
    // menu.onAction) lands here with ?action=open&t=<nonce> so it pops the
    // native file picker immediately (and New Game… with ?action=new, which
    // opens the New game dialog the same way), instead of making the user click
    // the "Open game…" button after already choosing this route. A
    // reactive $effect (not onMount) because the menu can fire while this
    // page is already mounted — e.g. the user is already sitting at /open —
    // and SvelteKit doesn't remount a page for a same-route, query-only
    // navigation; the nonce is what makes goto() to "the same" URL actually
    // navigate at all, and this effect is what notices it once it does.
    // The native "Open Recent" submenu reuses the same nonce mechanism —
    // ?action=open-recent&dir=...&file=...&t=<nonce>, set by +layout.svelte's
    // onOpenRecent handler — instead of a second menu→renderer IPC round trip.
    let handledOpenNonce = "";
    $effect(() => {
        const params = page.url.searchParams;
        const nonce = params.get("t");
        if (!isElectronApp || nonce === handledOpenNonce) return;
        const action = params.get("action");
        if (action === "new") {
            handledOpenNonce = nonce ?? "";
            newGameOpen = true;
        } else if (action === "open") {
            handledOpenNonce = nonce ?? "";
            void handleOpenFolder();
        } else if (action === "open-recent") {
            const dirPath = params.get("dir");
            const filename = params.get("file");
            if (dirPath && filename) {
                handledOpenNonce = nonce ?? "";
                void loadFromElectron(dirPath, filename);
            }
        }
    });

    function relativeTime(ms: number): string {
        const mins = Math.round((Date.now() - ms) / 60000);
        if (mins < 1) return t("common.relativeTime.justNow");
        if (mins < 60) return t("common.relativeTime.minutesAgo", { mins });
        const hours = Math.round(mins / 60);
        if (hours < 24) return t("common.relativeTime.hoursAgo", { hours });
        return t("common.relativeTime.daysAgo", { days: Math.round(hours / 24) });
    }

    function folderName(dirPath: string): string {
        return dirPath.split(/[\\/]/).pop() || dirPath;
    }

    // Matches each platform's own term for its file manager, same as any
    // native app's "Show in Finder"/"Show in Explorer" context-menu item.
    const electronPlatform = typeof window !== "undefined" ? window.electronApp?.platform : undefined;
    const showInFolderLabel = electronPlatform === "Mac" ? t("openPage.showInFinder")
        : electronPlatform === "Windows" ? t("openPage.showInExplorer")
        : t("openPage.showInFolder");

    // The New game dialog (NewGameDialog.svelte), which does all the creating
    let newGameOpen = $state(false);

    // openGame() sets lastOpenGameError with the actual reason (a missing library, invalid XML,
    // ...) whenever it returns false — prefer that over a generic message so the user isn't just
    // told "it failed" with no way to act on it.
    function openGameErrorMessage(fallback: string): string {
        return get(lastOpenGameError) ?? fallback;
    }

    async function handleOpenFolder() {
        if (isElectron()) return handleOpenFileElectron();
        error = null;
        try {
            const result = await openDirectory();
            if (!result) return;
            if (result.files.length === 0) {
                error = t("openPage.noAslxFilesFound");
                return;
            }
            if (result.files.length === 1) {
                await loadFrom(result.dir, result.files[0]);
            } else {
                pendingDir = result.dir;
                pendingFiles = result.files.sort();
            }
        } catch (err) {
            error = String(err);
        }
    }

    async function handleOpenFileElectron() {
        error = null;
        try {
            const result = await openElectronFile();
            if (!result) return;
            await loadFromElectron(result.dirPath, result.filename);
        } catch (err) {
            error = String(err);
        }
    }

    async function handlePickFile(filename: string) {
        if (pendingDir) {
            const dir = pendingDir;
            pendingDir = null;
            pendingFiles = [];
            await loadFrom(dir, filename);
        } else if (pendingZip) {
            const entries = pendingZip;
            pendingZip = null;
            pendingFiles = [];
            loading = true;
            error = null;
            try {
                const opened = await createLocalDraftFromZipEntry(entries, filename, askDraftClash, pendingIdSeed);
                if (!opened) { loading = false; return; }
                const { bytes, adapter } = opened;
                const ok = await openGame(bytes, adapter.filename, adapter);
                if (ok) { goto(`${base}/edit`); return; }
                error = openGameErrorMessage(t("openPage.failedToLoadGameFile"));
            } catch (err) {
                error = String(err);
            }
            loading = false;
        }
    }

    async function loadFrom(dir: FileSystemDirectoryHandle, filename: string) {
        loading = true;
        error = null;
        try {
            const loaded = await loadFileFromDirectory(dir, filename);
            const ok = await openGame(loaded.bytes, loaded.adapter.filename, loaded.adapter);
            if (ok) { goto(`${base}/edit`); return; }
            error = openGameErrorMessage(t("openPage.failedToLoadGameFile"));
        } catch (err) {
            error = String(err);
        }
        loading = false;
    }

    async function loadFromElectron(dirPath: string, filename: string) {
        loading = true;
        error = null;
        missingRecent = null;
        try {
            const loaded = await loadElectronFile(dirPath, filename);
            const ok = await openGame(loaded.bytes, loaded.adapter.filename, loaded.adapter);
            if (ok) { goto(`${base}/edit`); return; }
            error = openGameErrorMessage(t("openPage.failedToLoadGameFile"));
        } catch (err) {
            if (err instanceof FileNotFoundError) {
                error = t("common.fileNotFound", { filename: err.filename, folder: err.dirPath });
                missingRecent = recentGames.find((g) => g.dirPath === err.dirPath && g.filename === err.filename) ?? null;
            } else {
                error = describeElectronError(err);
            }
        }
        loading = false;
    }

    // Set alongside error when a Recent entry's file has gone, so the error can
    // offer to drop it from the list.
    let missingRecent = $state<RecentGame | null>(null);

    async function handleRemoveMissingRecent() {
        if (!missingRecent) return;
        const game = missingRecent;
        error = null;
        missingRecent = null;
        await handleRemoveRecent(game);
    }

    async function handleImportFile() {
        error = null;
        try {
            const file = await pickFile(".aslx,.zip");
            if (!file) return;
            loading = true;
            const result = await createLocalDraftFromFile(file, askDraftClash);
            if (result.kind === "cancelled") {
                loading = false;
                return;
            }
            if (result.kind === "chooseEntry") {
                loading = false;
                pendingIdSeed = undefined;
                pendingZip = result.entries;
                pendingFiles = result.names;
                return;
            }
            const ok = await openGame(result.bytes, result.adapter.filename, result.adapter);
            if (ok) { goto(`${base}/edit`); return; }
            error = openGameErrorMessage(t("openPage.failedToLoadGameFile"));
        } catch (err) {
            error = String(err);
        }
        loading = false;
    }

    // A docs page's "Open in editor" link (#3314, site/src/components/QuestDemo.astro) comes
    // here as ?url=<example>: the example is fetched and imported as a local draft, as Import
    // game file does, and opened in the editor. Only the docs sites' own examples are accepted
    // (docs-example-url.ts), and games on textadventures.co.uk that are attached to forum posts or
    // were made in its own online editor (textadventures-game-url.ts), which open the same way once
    // the user has said yes. Not in Electron: a browser link can't reach the desktop app.
    onMount(() => {
        if (isElectronApp) return;
        const raw = page.url.searchParams.get("url");
        if (raw !== null) void openLinkedGame(raw);
    });

    async function openLinkedGame(raw: string) {
        // Takes ?url= out of the address first, so going back to this page, or reloading it,
        // doesn't import the game again.
        await goto(`${base}/open`, { replace: true, shallow: true });
        const exampleUrl = docsExampleUrl(raw);
        const siteGame = exampleUrl ? null : textAdventuresGame(raw);
        const url = exampleUrl ?? siteGame?.url;
        if (!url) {
            error = t("openPage.linkNotAllowed");
            return;
        }
        // Wait for the storage check, which shows its own notice when drafts can't be kept.
        if (!(await checkBrowserStorage()).ok) return;
        if (siteGame) {
            const message = siteGame.kind === "account"
                ? t("openPage.accountGameConfirm", { name: siteGame.filename })
                : t("openPage.forumGameConfirm", { name: siteGame.filename });
            const confirmed = await confirmDialog(message, { confirmLabel: t("openPage.forumGameConfirmOpen") });
            if (!confirmed) return;
        }
        loading = true;
        error = null;
        let file: File;
        try {
            const response = await fetch(url, { credentials: "omit" });
            if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
            file = new File([await response.arrayBuffer()], siteGame?.filename ?? docsExampleFilename(url));
        } catch (err) {
            const detail = String(err);
            error = siteGame?.kind === "account" ? t("openPage.accountGameFetchFailed", { detail })
                : siteGame ? t("openPage.forumGameFetchFailed", { detail })
                : t("openPage.exampleFetchFailed", { detail });
            loading = false;
            return;
        }
        try {
            // A second click on the same link finds the draft the first one made (it has the
            // game's gameid). The reader has most likely been changing it, so opening
            // it is the first choice here.
            let openExisting: string | null = null;
            // An old game can have no gameid. Not for a forum attachment, which other people open too:
            // they'd all get the same gameid, and only one of them could publish a game with it.
            const idSeed = siteGame?.kind === "account" ? url.pathname : undefined;
            const result = await createLocalDraftFromFile(file, async (existing) => {
                const name = existing.filename;
                const message = siteGame?.kind === "account" ? t("openPage.accountGameClashMessage", { name })
                    : siteGame ? t("openPage.forumGameClashMessage", { name })
                    : t("openPage.exampleClashMessage", { name });
                const choice = await chooseDialog<DraftClashChoice | "open">(
                    await withOpenElsewhereNote(message, existing.gameId), [
                        { label: t("common.cancel"), value: null },
                        { label: t("openPage.importClashReplace"), value: "replace", danger: true },
                        { label: t("openPage.importClashCopy"), value: "copy" },
                        { label: t("openPage.exampleClashOpen"), value: "open" },
                    ]);
                if (choice === "open") {
                    openExisting = existing.gameId;
                    return null;
                }
                return choice;
            }, idSeed);
            if (openExisting !== null) {
                loading = false;
                await handleOpenDraft(openExisting);
                return;
            }
            if (result.kind === "chooseEntry") {
                // A zip with several games in it: the page lists them, as for Import game file
                loading = false;
                pendingIdSeed = idSeed;
                pendingZip = result.entries;
                pendingFiles = result.names;
                return;
            }
            if (result.kind !== "opened") {
                loading = false;
                return;
            }
            const ok = await openGame(result.bytes, result.adapter.filename, result.adapter);
            if (ok) { goto(`${base}/edit`); return; }
            error = openGameErrorMessage(t("openPage.failedToLoadGameFile"));
        } catch (err) {
            error = String(err);
        }
        loading = false;
        void refreshDrafts();
    }

    // An imported game has the same gameid as a draft that's already here (an
    // old backup of it, or a copy of the same .aslx): ask before writing over it.
    async function askDraftClash(existing: LocalDraftSummary): Promise<DraftClashChoice> {
        const message = await withOpenElsewhereNote(t("openPage.importClashMessage", { name: existing.filename }), existing.gameId);
        return chooseDialog<DraftClashChoice>(message, [
            { label: t("common.cancel"), value: null },
            { label: t("openPage.importClashCopy"), value: "copy" },
            { label: t("openPage.importClashReplace"), value: "replace", danger: true },
        ]);
    }

    // A clash prompt also says when the draft it would replace is open in another tab (#3481).
    async function withOpenElsewhereNote(message: string, gameId: string): Promise<string> {
        return (await isDraftOpenElsewhere(gameId)) ? `${message} ${t("openPage.draftOpenElsewhereNote")}` : message;
    }

    // Opening a draft that's open in another tab asks first (#3481). Both tabs can still edit it:
    // the disk check makes the second one to save ask which version to keep.
    async function confirmOpenElsewhere(gameId: string, filename: string): Promise<boolean> {
        if (!(await isDraftOpenElsewhere(gameId))) return true;
        return confirmDialog(t("openPage.draftOpenElsewhere", { name: filename }), { confirmLabel: t("openPage.draftOpenElsewhereOpen") });
    }

    async function handleOpenDraft(gameId: string) {
        error = null;
        loading = true;
        try {
            const loaded = await loadLocalDraft(gameId);
            if (!loaded) {
                error = t("openPage.couldNotOpenDraft");
            } else if (await confirmOpenElsewhere(gameId, loaded.adapter.filename)) {
                const ok = await openGame(loaded.bytes, loaded.adapter.filename, loaded.adapter);
                if (ok) { goto(`${base}/edit`); return; }
                error = openGameErrorMessage(t("openPage.failedToLoadGameFile"));
            }
        } catch (err) {
            error = String(err);
        }
        loading = false;
    }

    async function handleDeleteDraft(gameId: string, filename: string) {
        const confirmed = await confirmDialog(t("openPage.deleteDraftConfirm", { name: filename }), { confirmLabel: t("common.delete"), danger: true });
        if (!confirmed) return;
        await deleteLocalDraft(gameId);
        await refreshDrafts();
    }

    // Bundles the draft's raw stored .aslx plus its assets into a .zip, same shape as
    // editor-store's backupGame() — but reads straight from OPFS via loadLocalDraft()/listAssets()
    // rather than _bridge.Save(), so it's deliberately independent of openGame()/the WASM editor.
    // That's the whole point: a draft that can no longer be *loaded* (e.g. hand-edited into an
    // invalid state via Code View) can still be gotten out of the browser complete with its
    // assets, to fix elsewhere or send to someone for help, rather than being permanently stuck.
    async function handleDownloadDraft(gameId: string, filename: string) {
        // Before reading, as in backupGame(): a change saved meanwhile may not be in the backup.
        const backedUpAt = Date.now();
        const loaded = await loadLocalDraft(gameId);
        if (!loaded) {
            error = t("openPage.couldNotReadDraft");
            return;
        }
        const zipEntries: Record<string, Uint8Array> = { [filename]: loaded.bytes };
        for (const asset of await loaded.adapter.listAssets()) {
            const blob = await loaded.adapter.getAsset(asset.key);
            if (blob) zipEntries[asset.key] = new Uint8Array(await blob.arrayBuffer());
        }
        const zipBytes = zipSync(zipEntries);
        triggerDownload(zipBytes, backupZipName(filename));
        await markDraftBackedUp(gameId, backedUpAt);
        await refreshDrafts();
    }

    // Removes a Recent entry only — never touches the actual file on disk.
    async function handleRemoveRecent(game: RecentGame) {
        await removeRecentGame(game.dirPath, game.filename);
        await refreshRecentGames();
    }
</script>

{#snippet startCard(testId: string, Icon: typeof FilePlus, label: string, hint: string, onclick: () => void, primary = false)}
    <button type="button" class="card start-card {primary ? "preset-outlined-primary-500" : "preset-outlined-surface-200-800"}" data-testid={testId} {onclick}>
        <Icon size={22} class="text-primary-500" />
        <span class="font-medium">{label}</span>
        <span class="text-xs text-surface-600-400">{hint}</span>
    </button>
{/snippet}

<main class="max-w-3xl mx-auto px-4 py-6 flex flex-col gap-8">
    <h1 class="text-2xl font-semibold">{t("openPage.title")}</h1>
    {#if storageBlockedDetail !== null}
        <section class="card preset-tonal-warning p-4 flex flex-col gap-2 text-sm" role="status" data-testid="storage-blocked">
            <p class="font-semibold">{t("openPage.storageBlockedTitle")}</p>
            <p>{t("openPage.storageBlockedBody")}</p>
            {#if canUseFSA}
                <p>{t("openPage.storageBlockedFolder")}</p>
            {/if}
            <p>{t("openPage.storageBlockedFix")}</p>
            <a class="anchor self-start" href={DOCS_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer">
                {t("openPage.storageBlockedDownload")}
            </a>
            <p class="text-xs text-surface-600-400 break-words">{t("openPage.storageBlockedDetail")} {storageBlockedDetail}</p>
        </section>
    {/if}
    {#if loading}
        <div class="flex flex-col items-center gap-3 py-12">
            <div class="size-10 rounded-full border-4 border-surface-300-700 border-t-primary-500 animate-spin"></div>
            <p class="text-surface-600-400 text-sm">{$loadingStatus}</p>
        </div>
    {:else if pendingFiles.length > 0}
        <section aria-labelledby="pick-heading" class="flex flex-col gap-3">
            <h2 id="pick-heading" class="section-heading">{t("openPage.multipleFilesFound")}</h2>
            <ul class="card preset-outlined-surface-200-800 divide-y divide-surface-200-800">
                {#each pendingFiles as file (file)}
                    <li>
                        <button type="button" class="list-row w-full text-left px-4 py-2.5 font-medium" onclick={() => handlePickFile(file)}>
                            {file.slice(file.lastIndexOf("/") + 1)}
                        </button>
                    </li>
                {/each}
            </ul>
            <button
                type="button"
                class="btn btn-sm preset-tonal self-start"
                onclick={() => { pendingDir = null; pendingZip = null; pendingFiles = []; }}
            >{t("common.cancel")}</button>
        </section>
    {:else}
        {#if !nothingToOpen}
            <section aria-labelledby="start-heading" class="flex flex-col gap-3">
                <h2 id="start-heading" class="section-heading">{t("openPage.start")}</h2>
                <div class="grid gap-3 sm:grid-cols-3">
                    {@render startCard(
                        "new-game",
                        FilePlus,
                        t("openPage.newGame"),
                        isElectronApp ? t("openPage.newGameHintFolder")
                            : storageBlockedDetail !== null ? t("openPage.whereFolder")
                            : canUseFSA ? t("openPage.newGameHintEither")
                            : t("openPage.whereBrowserHint"),
                        () => newGameOpen = true,
                        true,
                    )}
                    {#if isElectronApp}
                        {@render startCard("open-game", FolderOpen, t("openPage.openGameEllipsis"), t("openPage.openGameHintElectron"), handleOpenFolder)}
                    {:else}
                        {#if storageBlockedDetail === null}
                            {@render startCard("import-game", FileUp, t("openPage.importGameFile"), t("openPage.importGameHint"), handleImportFile)}
                        {/if}
                        {#if canUseFSA}
                            {@render startCard("open-game-folder", FolderOpen, t("openPage.openGameFolder"), t("openPage.openGameFolderHint"), handleOpenFolder)}
                        {/if}
                    {/if}
                </div>
                {#if error}
                    <div class="flex flex-wrap items-center gap-2" role="alert">
                        <p class="text-error-600-400 text-sm whitespace-pre-wrap">{error}</p>
                        {#if missingRecent}
                            <button type="button" class="btn btn-xs preset-tonal" onclick={handleRemoveMissingRecent}>
                                {t("openPage.removeFromRecent")}
                            </button>
                        {:else if $lastFailedGameBytes}
                            <button type="button" class="btn btn-xs preset-tonal" onclick={() => goto(`${base}/edit`)}>
                                {t("openPage.fixInSafeMode")}
                            </button>
                        {/if}
                    </div>
                {/if}
            </section>
        {/if}

        {#if isElectronApp && recentGames.length > 0}
            <section aria-labelledby="recent-heading" class="flex flex-col gap-3">
                <h2 id="recent-heading" class="section-heading">{t("openPage.recent")}</h2>
                <ul class="card preset-outlined-surface-200-800 divide-y divide-surface-200-800">
                    {#each recentGames as game (game.dirPath + "/" + game.filename)}
                        <li class="flex items-center gap-1 pr-2">
                            <button
                                type="button"
                                class="list-row flex-1 min-w-0 text-left px-4 py-2.5 flex flex-col"
                                onclick={() => loadFromElectron(game.dirPath, game.filename)}
                            >
                                <span class="font-medium truncate">{game.filename}</span>
                                <span class="text-xs text-surface-600-400 truncate" title={game.dirPath}>{folderName(game.dirPath)} · {relativeTime(game.lastOpened)}</span>
                            </button>
                            <button
                                type="button"
                                class="btn-icon btn-icon-sm"
                                title={showInFolderLabel}
                                aria-label={showInFolderLabel}
                                onclick={() => showItemInFolder(game.dirPath, game.filename)}
                            ><FolderOpen size={15} /></button>
                            <button
                                type="button"
                                class="btn-icon btn-icon-sm"
                                title={t("openPage.removeFromRecent")}
                                aria-label={t("openPage.removeFromRecent")}
                                onclick={() => handleRemoveRecent(game)}
                            ><X size={15} /></button>
                        </li>
                    {/each}
                </ul>
            </section>
        {/if}

        {#if !isElectronApp && storageBlockedDetail === null && drafts.length > 0}
            <section aria-labelledby="drafts-heading" class="flex flex-col gap-3">
                <h2 id="drafts-heading" class="section-heading">{t("openPage.yourLocalDrafts")}</h2>
                <ul class="card preset-outlined-surface-200-800 divide-y divide-surface-200-800">
                    {#each drafts as draft (draft.gameId)}
                        <li class="flex items-center gap-1 pr-2">
                            <button
                                type="button"
                                class="list-row flex-1 min-w-0 text-left px-4 py-2.5 flex flex-col"
                                onclick={() => handleOpenDraft(draft.gameId)}
                            >
                                <span class="font-medium truncate">{draft.filename}</span>
                                <span class="text-xs text-surface-600-400">
                                    {relativeTime(draft.lastModified)} ·
                                    {#if draftNeedsBackup(draft)}
                                        <span class="text-warning-700-300">{t("openPage.draftNotBackedUp")}</span>
                                    {:else}
                                        {t("openPage.draftBackedUp", { when: relativeTime(draft.lastBackupAt!) })}
                                    {/if}
                                </span>
                            </button>
                            <button
                                type="button"
                                class="btn-icon btn-icon-sm"
                                title={t("openPage.downloadDraftTitle")}
                                aria-label={t("openPage.downloadDraftAriaLabel")}
                                onclick={() => handleDownloadDraft(draft.gameId, draft.filename)}
                            ><Download size={15} /></button>
                            <button
                                type="button"
                                class="btn-icon btn-icon-sm hover:preset-tonal-error"
                                title={t("openPage.deleteDraft")}
                                aria-label={t("openPage.deleteDraft")}
                                onclick={() => handleDeleteDraft(draft.gameId, draft.filename)}
                            ><Trash2 size={15} /></button>
                        </li>
                    {/each}
                </ul>
                {#if isSafari}
                    <p class="text-xs text-surface-600-400">{t("openPage.safariWarning")}</p>
                {/if}
            </section>
        {/if}

        <!-- Deliberately the tutorial rather than the docs home: everyone who
             reaches this page is about to author a game, and HomeHeader's
             Documentation link already covers the general case. -->
        <p class="text-sm text-surface-600-400">
            {t("openPage.newToQuestViva")}
            <a class="anchor" href={DOCS_TUTORIAL_URL} target="_blank" rel="noopener noreferrer">
                {t("openPage.readTheTutorial")}
            </a>
        </p>
    {/if}
</main>

{#if newGameOpen}
    <NewGameDialog
        {isElectronApp}
        {canUseFSA}
        storageBlocked={storageBlockedDetail !== null}
        onclose={() => newGameOpen = false}
    />
{/if}

<style>
    .section-heading {
        font-size: var(--text-sm);
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.025em;
        color: var(--color-surface-600-400);
    }
    .start-card {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.35rem;
        padding: 1rem;
        text-align: left;
    }
    .start-card:hover,
    .list-row:hover {
        background-color: var(--color-surface-100-900);
    }
</style>
