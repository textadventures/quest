<script lang="ts">
    // The Create tab's New game dialog: a name, the game type and language, and
    // where the game is kept. Creating opens it in the editor; the dialog only
    // closes itself on Cancel, since success navigates away from /open.
    import { get } from "svelte/store";
    import { goto } from "$app/navigation";
    import { base } from "#lib/base-path.js";
    import { openGame, loadingStatus, lastOpenGameError, lastFailedGameBytes } from "#lib/editor-store.js";
    import { createLocalGame } from "#lib/filesystem/browser-adapter.js";
    import { createElectronGame, getDefaultGamesDir, pickGameLocation } from "#lib/filesystem/electron-adapter.js";
    import { createLocalDraft, parseGameIdFromAslx } from "#lib/filesystem/local-adapter.js";
    import { getGameTemplates } from "#lib/game-templates.js";
    import type { GameTemplate } from "#lib/game-templates.js";
    import { loadWasm } from "#lib/wasm.js";
    import { trapFocus } from "#lib/actions/trapFocus.js";
    import { t, locale } from "#lib/i18n/index.js";
    import { SQUIFFY_URL } from "#lib/squiffy-links.js";

    interface Props {
        isElectronApp: boolean;
        // FSA folder access, browsers only (see routes/open/+page.svelte's canUseFSA)
        canUseFSA: boolean;
        // The browser won't let us keep drafts in OPFS, so a folder is the only place left
        storageBlocked: boolean;
        onclose: () => void;
    }

    const { isElectronApp, canUseFSA, storageBlocked, onclose }: Props = $props();

    type Where = "browser" | "folder";
    // Electron only ever makes a folder (it has its own location row below); a
    // browser makes an OPFS draft by default, so trying the editor never opens
    // with a folder-permission prompt, and offers a folder alongside when it can.
    // svelte-ignore state_referenced_locally
    let where = $state<Where>(isElectronApp || storageBlocked ? "folder" : "browser");
    // svelte-ignore state_referenced_locally
    const offerWhere = !isElectronApp && canUseFSA && !storageBlocked;

    let name = $state("");
    let nameEl = $state<HTMLInputElement>();
    $effect(() => { nameEl?.focus(); });

    let templates = $state<GameTemplate[]>([]);
    let selectedTemplateId = $state("");
    let templatesLoading = $state(true);
    let templatesError = $state<string | null>(null);

    const selectedTemplate = $derived(templates.find(tpl => tpl.id === selectedTemplateId) ?? null);
    const textAdventureTemplates = $derived(templates.filter(tpl => tpl.type === "textadventure"));
    const gamebookTemplates = $derived(templates.filter(tpl => tpl.type === "gamebook"));
    // Remembered per type, so flipping Gamebook and back keeps the language chosen for each
    let lastTextAdventureTemplateId = "";
    let lastGamebookTemplateId = "";
    // Gamebook mode keeps working, but new choice-based stories are pointed to Squiffy (#2918),
    // so the Text adventure / Gamebook choice only appears once asked for.
    let showGamebookOption = $state(false);

    // Game templates are labelled by their own language's name (e.g. "Deutsch", not "German" —
    // see EditorController.AddTemplateData's stem/`template=` attribute fallback), so the UI
    // locale needs mapping to the matching template label. Only covers locales this UI actually
    // offers (see SUPPORTED_LOCALES); anything else falls back to English.
    const TEMPLATE_LABEL_BY_LOCALE: Record<string, string> = { en: "English", de: "Deutsch", es: "Español" };
    // Gamebook templates keep the "Gamebook" stem as their base label rather than being named
    // after the language — see Gamebook-Deutsch.template/Gamebook-Espanol.template.
    const GAMEBOOK_TEMPLATE_LABEL_BY_LOCALE: Record<string, string> = { en: "Gamebook", de: "Gamebook (Deutsch)", es: "Gamebook (Español)" };

    function defaultTemplateLabel(): string {
        return TEMPLATE_LABEL_BY_LOCALE[get(locale)] ?? "English";
    }

    function defaultGamebookTemplateLabel(): string {
        return GAMEBOOK_TEMPLATE_LABEL_BY_LOCALE[get(locale)] ?? "Gamebook";
    }

    // The "Gamebook" stem is redundant in a list already scoped to the Gamebook option —
    // show just the language, matching how the Text adventure list shows "English" alone.
    function gamebookTemplateDisplayLabel(label: string): string {
        const match = /^Gamebook(?:\s*\(([^)]+)\))?$/.exec(label);
        if (!match) return label;
        return match[1] ?? "English";
    }

    void getGameTemplates().then(
        (loaded) => {
            templates = loaded;
            const defaultTemplate = loaded.find(tpl => tpl.label === defaultTemplateLabel())
                ?? loaded.find(tpl => tpl.label === "English") ?? loaded[0];
            if (defaultTemplate) selectedTemplateId = defaultTemplate.id;
            templatesLoading = false;
        },
        (err: unknown) => {
            templatesError = String(err);
            templatesLoading = false;
        },
    );

    function chooseType(type: "textadventure" | "gamebook") {
        if (selectedTemplate?.type === "textadventure") lastTextAdventureTemplateId = selectedTemplate.id;
        if (selectedTemplate?.type === "gamebook") lastGamebookTemplateId = selectedTemplate.id;
        if (type === "gamebook") {
            const preferred = gamebookTemplates.find(tpl => tpl.id === lastGamebookTemplateId);
            const localeDefault = gamebookTemplates.find(tpl => tpl.label === defaultGamebookTemplateLabel())
                ?? gamebookTemplates.find(tpl => tpl.label === "Gamebook");
            selectedTemplateId = (preferred ?? localeDefault ?? gamebookTemplates[0])?.id ?? "";
        } else {
            const preferred = textAdventureTemplates.find(tpl => tpl.id === lastTextAdventureTemplateId);
            const localeDefault = textAdventureTemplates.find(tpl => tpl.label === defaultTemplateLabel())
                ?? textAdventureTemplates.find(tpl => tpl.label === "English");
            selectedTemplateId = (preferred ?? localeDefault ?? textAdventureTemplates[0])?.id ?? "";
        }
    }

    // Electron's new-game location — defaults to Documents/Quest Games (matches Quest 5's
    // desktop editor) unless the user picks somewhere else via "Change location…".
    let electronGamesDir = $state("");
    // svelte-ignore state_referenced_locally
    if (isElectronApp) void getDefaultGamesDir().then(dir => { if (!electronGamesDir) electronGamesDir = dir; });

    async function handleChangeLocation() {
        const picked = await pickGameLocation(electronGamesDir || undefined);
        if (picked) electronGamesDir = picked;
        nameEl?.focus();
    }

    let creating = $state(false);
    let error = $state<string | null>(null);

    function safeFilename(gameName: string): string {
        return (gameName.replace(/[^a-zA-Z0-9 _-]/g, "").trim() || "game") + ".aslx";
    }

    // openGame() sets lastOpenGameError with the actual reason (a missing library, invalid XML,
    // ...) whenever it returns false — prefer that over a generic message.
    function openGameErrorMessage(): string {
        return get(lastOpenGameError) ?? t("openPage.failedToLoadNewGame");
    }

    async function create() {
        if (creating) return;
        const trimmed = name.trim();
        if (!trimmed) { error = t("openPage.enterGameName"); nameEl?.focus(); return; }
        if (!selectedTemplateId) { error = t("openPage.selectTemplate"); return; }
        error = null;
        creating = true;
        try {
            const bridge = await loadWasm();
            const content = bridge.CreateGameFromTemplate(selectedTemplateId, trimmed);
            const filename = safeFilename(trimmed);
            let ok: boolean;
            if (isElectronApp) {
                // Errors (e.g. a folder with that name already exists there) land in the catch below
                const parentDir = electronGamesDir || await getDefaultGamesDir();
                const result = await createElectronGame(parentDir, filename, content);
                ok = await openGame(result.bytes, result.adapter.filename, result.adapter);
            } else if (where === "folder") {
                const result = await createLocalGame(filename, content);
                // null: the user cancelled the folder picker, so stay in the dialog
                if (!result) { creating = false; return; }
                ok = await openGame(result.loaded.bytes, result.loaded.adapter.filename, result.loaded.adapter);
            } else {
                const gameId = parseGameIdFromAslx(content);
                if (!gameId) { error = t("openPage.missingGameId"); creating = false; return; }
                const adapter = await createLocalDraft(gameId, filename, content);
                ok = await openGame(new TextEncoder().encode(content), filename, adapter);
            }
            if (ok) { goto(`${base}/edit`); return; }
            error = openGameErrorMessage();
        } catch (err) {
            error = String(err);
        }
        creating = false;
    }

    function handleKeydown(e: KeyboardEvent) {
        if (e.key === "Escape" && !creating) onclose();
        // Enter on a button or a radio is that control's own
        if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type === "text") {
            e.preventDefault();
            void create();
        }
    }

    function onBackdropClick(e: MouseEvent) {
        if (e.target === e.currentTarget && !creating) onclose();
    }
</script>

<div
    role="dialog"
    aria-modal="true"
    aria-labelledby="new-game-heading"
    tabindex="-1"
    class="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4"
    onclick={onBackdropClick}
    onkeydown={handleKeydown}
    use:trapFocus
>
    <div class="card bg-surface-50-950 rounded-xl shadow-xl w-full max-w-md p-6 flex flex-col gap-4 max-h-full overflow-y-auto">
        <h2 id="new-game-heading" class="text-base font-semibold">{t("openPage.newGame")}</h2>

        <label class="flex flex-col gap-1 text-sm">
            <span>{t("openPage.nameLabel")}</span>
            <input
                bind:this={nameEl}
                bind:value={name}
                type="text"
                autocapitalize="off"
                class="input text-sm"
                placeholder={t("openPage.gameNamePlaceholder")}
                disabled={creating}
            />
        </label>

        {#if templatesLoading}
            <div class="flex items-center gap-2 text-surface-600-400 text-sm">
                <div class="size-4 rounded-full border-2 border-surface-300-700 border-t-primary-500 animate-spin"></div>
                {t("openPage.loadingTemplates")}
            </div>
        {:else if templatesError}
            <p class="text-error-600-400 text-sm">{templatesError}</p>
        {:else}
            {#if showGamebookOption}
                <fieldset class="flex flex-col gap-1 text-sm">
                    <legend class="mb-1">{t("openPage.gameType")}</legend>
                    <div class="flex gap-4">
                        {#each [{ value: "textadventure", label: t("common.textAdventure") }, { value: "gamebook", label: t("common.gamebook") }] as type (type.value)}
                            <label class="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="radio"
                                    class="radio"
                                    name="gametype"
                                    checked={selectedTemplate?.type === type.value}
                                    disabled={creating}
                                    onchange={() => chooseType(type.value as "textadventure" | "gamebook")}
                                />
                                <span>{type.label}</span>
                            </label>
                        {/each}
                    </div>
                </fieldset>
            {/if}
            {#if (selectedTemplate?.type === "textadventure" && textAdventureTemplates.length > 1) || (selectedTemplate?.type === "gamebook" && gamebookTemplates.length > 1)}
                <label class="flex flex-col gap-1 text-sm">
                    <span>{t("openPage.language")}</span>
                    <select class="select text-sm leading-tight" bind:value={selectedTemplateId} disabled={creating}>
                        {#if selectedTemplate?.type === "gamebook"}
                            {#each gamebookTemplates as tpl (tpl.id)}
                                <option value={tpl.id}>{gamebookTemplateDisplayLabel(tpl.label)}</option>
                            {/each}
                        {:else}
                            {#each textAdventureTemplates as tpl (tpl.id)}
                                <option value={tpl.id}>{tpl.label}</option>
                            {/each}
                        {/if}
                    </select>
                </label>
            {/if}
            <p class="text-sm text-surface-600-400" data-testid="squiffy-prompt">
                {t("openPage.choiceStoryPrompt")}
                <a class="anchor" href={SQUIFFY_URL} target="_blank" rel="noopener noreferrer">{t("openPage.trySquiffy")}</a>
                {#if !showGamebookOption && gamebookTemplates.length > 0}
                    <br />
                    <button type="button" class="anchor" data-testid="show-gamebook-option" disabled={creating} onclick={() => { showGamebookOption = true; chooseType("gamebook"); }}>{t("openPage.makeGamebookInstead")}</button>
                {/if}
            </p>
        {/if}

        {#if isElectronApp}
            <div class="text-xs text-surface-600-400 flex flex-col gap-1">
                <span>{t("openPage.willBeCreatedIn")}</span>
                <span class="font-mono break-all text-surface-950-50" data-testid="new-game-path">{electronGamesDir || "…"}</span>
                <button type="button" class="anchor self-start" onclick={handleChangeLocation} disabled={creating}>{t("openPage.changeLocation")}</button>
            </div>
        {:else if offerWhere}
            <fieldset class="flex flex-col gap-2 text-sm">
                <legend class="mb-1">{t("openPage.keepItLabel")}</legend>
                <label class="flex items-start gap-2 cursor-pointer">
                    <input type="radio" class="radio mt-0.5" name="where" value="browser" bind:group={where} disabled={creating} />
                    <span class="flex flex-col">
                        <span>{t("openPage.whereBrowser")}</span>
                        <span class="text-xs text-surface-600-400">{t("openPage.whereBrowserHint")}</span>
                    </span>
                </label>
                <label class="flex items-start gap-2 cursor-pointer">
                    <input type="radio" class="radio mt-0.5" name="where" value="folder" bind:group={where} disabled={creating} />
                    <span class="flex flex-col">
                        <span>{t("openPage.whereFolder")}</span>
                        <span class="text-xs text-surface-600-400">{t("openPage.whereFolderHint")}</span>
                    </span>
                </label>
            </fieldset>
        {:else if where === "folder"}
            <p class="text-xs text-surface-600-400">{t("openPage.whereFolderHint")}</p>
        {:else}
            <p class="text-xs text-surface-600-400">{t("openPage.whereBrowserHint")}</p>
        {/if}

        {#if error}
            <p class="text-sm text-error-600-400 whitespace-pre-wrap" role="alert">{error}</p>
            {#if $lastFailedGameBytes}
                <button type="button" class="btn btn-xs preset-tonal self-start" onclick={() => goto(`${base}/edit`)}>
                    {t("openPage.fixInSafeMode")}
                </button>
            {/if}
        {/if}

        <div class="flex flex-wrap items-center justify-end gap-2">
            {#if creating}
                <div class="flex items-center gap-2 mr-auto text-surface-600-400 text-sm">
                    <div class="size-4 rounded-full border-2 border-surface-300-700 border-t-primary-500 animate-spin"></div>
                    <span>{$loadingStatus || t("openPage.creating")}</span>
                </div>
            {/if}
            <button type="button" class="btn btn-sm preset-tonal" onclick={onclose} disabled={creating}>{t("common.cancel")}</button>
            <button
                type="button"
                class="btn btn-sm preset-filled-primary-500"
                data-testid="create-game"
                onclick={create}
                disabled={creating || templatesLoading || !!templatesError || !name.trim()}
            >{where === "folder" && !isElectronApp ? t("openPage.createInFolderButton") : t("openPage.createButton")}</button>
        </div>
    </div>
</div>
