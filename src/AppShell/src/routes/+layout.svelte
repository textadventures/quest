<script lang="ts">
    import "../app.css";
    import type { Snippet } from "svelte";
    import { onMount } from "svelte";
    import { get } from "svelte/store";
    import { goto } from "$app/navigation";
    import { base } from "#lib/base-path.js";
    import { page } from "$app/state";
    import { PUBLIC_APPSHELL_VERSION, PUBLIC_BETA_SITE } from "$app/env/public";
    import { isLoaded, saveGame, saveGameAs, applyPendingCodeViewEdits, undo, redo, canUndo, canRedo, checkForExternalChanges } from "#lib/editor-store.js";
    import { isElectron } from "#lib/runtime.js";
    import { playElectronFile } from "#lib/filesystem/local-play.js";
    import { describeElectronError } from "#lib/filesystem/electron-adapter.js";
    import { showToast } from "#lib/toast.js";
    import { initI18n, localeReady } from "#lib/i18n/index.js";
    import { initTheme } from "#lib/theme-store.js";
    import { initDefaultCodeView } from "#lib/code-view-store.js";
    import { initMapDock } from "#lib/map-dock-store.js";
    import { initPreviewTarget } from "#lib/preview-target-store.js";
    import HomeHeader from "#components/HomeHeader.svelte";
    import HomeTabs from "#components/HomeTabs.svelte";
    import BetaBanner from "#components/BetaBanner.svelte";
    import UpdateBanner from "#components/UpdateBanner.svelte";
    import { availableUpdate, fetchCatalog } from "#lib/home-catalog.js";
    import ConfirmDialog from "#components/ConfirmDialog.svelte";
    import Toast from "#components/Toast.svelte";
    import SettingsModal from "#components/SettingsModal.svelte";

    let { children }: { children: Snippet } = $props();

    const isBetaSite = PUBLIC_BETA_SITE === "true";
    const rootPath = base || "/";

    // The editor lives at /edit, never at root or /open — so the tab bar's
    // visibility is a pure route check now, with no isLoaded involved. (It
    // used to also check isLoaded, back when root doubled as both the Play
    // tab and the editor canvas; that meant the tab bar and the page's own
    // rendering could disagree about which one was actually showing.)
    const showTabs = $derived(page.url.pathname !== `${base}/edit`);

    // Measured so pages that vertically center their content (e.g. /open)
    // can subtract the actual header+tabs height via the --home-bar-height
    // custom property below, instead of centering within the full 100svh
    // and landing too far down. bind:clientHeight re-measures on resize.
    let homeBarHeight = $state(0);
    $effect(() => {
        if (showTabs) document.documentElement.style.setProperty("--home-bar-height", `${homeBarHeight}px`);
        else document.documentElement.style.removeProperty("--home-bar-height");
    });

    // Play (and its game-detail pages) are always dark, matching the look the
    // standalone Home page had before this was folded into AppShell — Create
    // (/open) keeps following the editor's own theme choice (Light/Dark/Match
    // system, set in the Settings modal), since forcing that too would mean
    // redoing its markup to match.
    const isPlayContext = $derived(page.url.pathname === rootPath || page.url.pathname.startsWith(`${base}/play/`));

    // Printed once on load, same style as WasmPlayer's console banner — the
    // header no longer shows the version, so this is the only place to find it.
    console.log(
        "%cQuest Viva %c" + (PUBLIC_APPSHELL_VERSION || "dev") + "\n%chttps://questviva.com",
        "font-weight:700;font-size:14px;color:#0ea5e9",
        "font-weight:400;color:#64748b",
        "color:#64748b"
    );

    // Backs the desktop app's native File menu (see ElectronApp's main.ts /
    // preload.ts) — the menu itself can't touch editor-store, so it sends an
    // action here instead. Registered at the layout level (not routes/+page.svelte)
    // because it needs to fire — and navigate to /open — from anywhere, including
    // when a game is already loaded and the toolbar has no "open a different
    // project" button of its own.
    onMount(() => {
        void initI18n();
    });

    onMount(() => {
        void initTheme();
    });

    // The desktop app's update check: the catalog response says whether a
    // newer release is out (see UpdateInfo). Started here, not only by the
    // Play tab, so the banner also shows when the app opens on Create, or
    // once it leaves the editor it opened in (the editor has no tab bar, so
    // no banner). Not in the Microsoft Store build: the Store
    // updates the app itself, and the banner's link is the GitHub installer,
    // a different install.
    const checksForUpdates = isElectron() && !window.electronApp?.windowsStore;
    onMount(() => {
        if (!checksForUpdates) return;
        // No banner is the right outcome when the check fails (offline, say).
        fetchCatalog().catch(() => { /* ignored */ });
    });

    onMount(() => {
        void initDefaultCodeView();
        void initMapDock();
        void initPreviewTarget();
    });

    onMount(() => {
        if (!isElectron()) return;
        const unsubscribeAction = window.electronApp!.menu.onAction((action) => {
            switch (action) {
                case "new-game":
                case "open-file": {
                    // Edits autosave continuously, so switching games just needs the
                    // previous one flushed first — nothing is discarded, unlike the
                    // old confirm()-to-discard prompt this replaced.
                    void (async () => {
                        if (get(isLoaded)) await saveGame();
                        // goto() to the exact URL already showing is a no-op in SvelteKit —
                        // no navigation event fires, so nothing happens when the menu
                        // action is triggered while already sitting on /open. A per-click
                        // nonce guarantees a real navigation every time; routes/open/+page.svelte
                        // reacts to it via $app/state's page (not onMount), which re-runs on
                        // every navigation, remount or not.
                        const query = `?action=${action === "open-file" ? "open" : "new"}&t=${Date.now()}`;
                        void goto(`${base}/open${query}`);
                    })();
                    break;
                }
                // Explicit saves apply unapplied raw XML code view edits first, same as
                // Toolbar's own Save/Preview (see applyPendingCodeViewEdits).
                case "save":
                    if (get(isLoaded)) void applyPendingCodeViewEdits().then(ok => { if (ok) return saveGame(); });
                    break;
                case "save-as":
                    if (get(isLoaded)) void applyPendingCodeViewEdits().then(ok => { if (ok) return saveGameAs(); });
                    break;
                // Guarded on canUndo/canRedo rather than sent unconditionally
                // like the actions above: EditorCore's UndoLogger throws on
                // an empty undo/redo stack (there's no "NothingToRedo"
                // template fallback the way Undo has), so the native menu
                // item can't just forward blindly the way Toolbar.svelte's
                // buttons don't — they're `disabled` on the same flags.
                case "undo":
                    if (get(canUndo)) void undo();
                    break;
                case "redo":
                    if (get(canRedo)) void redo();
                    break;
            }
        });
        // Native "Open Recent" submenu (ElectronApp's main.ts) — same
        // flush-then-navigate pattern as open-folder above, just carrying a
        // specific game to load; routes/open/+page.svelte's $effect reads
        // dir/file/t off the query string and does the actual load.
        const unsubscribeRecent = window.electronApp!.menu.onOpenRecent((game) => {
            void (async () => {
                if (get(isLoaded)) await saveGame();
                const query = `?action=open-recent&dir=${encodeURIComponent(game.dirPath)}&file=${encodeURIComponent(game.filename)}&t=${Date.now()}`;
                void goto(`${base}/open${query}`);
            })();
        });
        // A play-kind file association (.quest/.asl/.cas) opened while this
        // window already exists (ElectronApp's main.ts routeOpenedFile, via
        // preload.ts's player.onOpenPlayFile) — routed to root with the same
        // query shape a cold-start open uses (see main.ts's initialUrlPath),
        // so PlayCatalog.svelte's own $effect handles both, with its busy
        // state and inline errors. Anywhere else (the editor, Create, a game
        // page) the player window is launched from here and this window stays
        // where it is: navigating away from the editor made the game being
        // edited look like it had vanished. The player handoff lives in
        // local-play.ts, not PlayCatalog, so it doesn't need the Play tab
        // mounted. Never touches the editor's loaded game either way.
        const unsubscribePlayFile = window.electronApp!.player.onOpenPlayFile((file) => {
            if (page.url.pathname === rootPath) {
                const query = `?action=play-file&dir=${encodeURIComponent(file.dirPath)}&file=${encodeURIComponent(file.filename)}&t=${Date.now()}`;
                void goto(`${rootPath}${query}`);
                return;
            }
            playElectronFile(file.dirPath, file.filename).catch((err: unknown) => {
                showToast(describeElectronError(err));
            });
        });
        // Main-process file watcher (ElectronApp's ipc/file-watch.ts, armed by
        // electron-adapter.ts): the game or a library changed outside the editor,
        // so reload it or ask (see checkForExternalChanges).
        const unsubscribeFileChanged = window.electronApp!.fileWatch.onChanged(() => { void checkForExternalChanges(); });
        return () => {
            unsubscribeAction();
            unsubscribeRecent();
            unsubscribePlayFile();
            unsubscribeFileChanged();
        };
    });
</script>

{#if $localeReady}
    {#if showTabs}
        <!-- The update and beta banners go inside the measured bar, so /open's
             centering allows for them. It isn't shown in the editor (/edit), which fills
             the whole window. -->
        <div class={isPlayContext ? "bg-surface-950" : ""} bind:clientHeight={homeBarHeight}>
            {#if checksForUpdates && $availableUpdate}
                <!-- Keyed so a newer release (Play refetches the catalog)
                     remounts it: a fresh banner rechecks its dismissal
                     against the new version instead of staying hidden. -->
                {#key $availableUpdate.latestVersion}
                    <UpdateBanner update={$availableUpdate} />
                {/key}
            {/if}
            {#if isBetaSite}
                <BetaBanner />
            {/if}
            <HomeHeader forceDark={isPlayContext} />
            <HomeTabs forceDark={isPlayContext} />
        </div>
    {/if}
    {@render children()}
{/if}
<ConfirmDialog />
<Toast />
<SettingsModal />
