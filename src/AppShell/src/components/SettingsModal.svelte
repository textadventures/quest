<script lang="ts">
    import { Switch } from "@skeletonlabs/skeleton-svelte";
    import { settingsModalOpen } from "#lib/settings-store.js";
    import { locale, setLocale, SUPPORTED_LOCALES, t } from "#lib/i18n/index.js";
    import { trapFocus } from "#lib/attachments/trapFocus.js";
    import { theme, setTheme, type ThemePreference } from "#lib/theme-store.js";
    import { defaultCodeView, setDefaultCodeView } from "#lib/code-view-store.js";
    import { warnBeforeCloseWithoutBackup, setWarnBeforeCloseWithoutBackup } from "#lib/backup-warning-store.js";
    import { isElectron } from "#lib/runtime.js";
    import { displayVersion } from "#lib/channel.js";

    let dialogEl = $state<HTMLDivElement>();
    $effect(() => { if ($settingsModalOpen) dialogEl?.focus(); });

    // Desktop only: in a browser, people bookmark whichever tab they want.
    // Read from main each time the modal opens, since main owns the value.
    const isDesktop = isElectron();
    let startTab = $state<"play" | "create">("play");
    $effect(() => {
        if (!$settingsModalOpen || !isDesktop) return;
        void window.electronApp!.startTab.get().then((tab) => { startTab = tab; }).catch(() => {});
    });

    // Desktop only, like the start tab. Both take effect on the next launch,
    // since Electron can only turn the GPU off, or pick X11, as it starts.
    // Once either switch differs from what this run started with, "Restart
    // now" appears below them. The X11 switch only shows in a Linux Wayland
    // session, the only place it does anything.
    let hardwareAcceleration = $state(true);
    let hardwareAccelerationRestartNeeded = $state(false);
    let forceX11Available = $state(false);
    let forceX11 = $state(false);
    let forceX11RestartNeeded = $state(false);
    const restartNeeded = $derived(hardwareAccelerationRestartNeeded || forceX11RestartNeeded);
    $effect(() => {
        if (!$settingsModalOpen || !isDesktop) return;
        void window.electronApp!.hardwareAcceleration.get().then((state) => {
            hardwareAcceleration = state.enabled;
            hardwareAccelerationRestartNeeded = state.restartNeeded;
        }).catch(() => {});
        void window.electronApp!.forceX11.get().then((state) => {
            forceX11Available = state.available;
            forceX11 = state.forced;
            forceX11RestartNeeded = state.restartNeeded;
        }).catch(() => {});
    });

    function handleHardwareAccelerationChange(enabled: boolean) {
        hardwareAcceleration = enabled;
        void window.electronApp!.hardwareAcceleration.set(enabled).then((state) => {
            hardwareAccelerationRestartNeeded = state.restartNeeded;
        }).catch(() => {});
    }

    function handleForceX11Change(forced: boolean) {
        forceX11 = forced;
        void window.electronApp!.forceX11.set(forced).then((state) => {
            forceX11RestartNeeded = state.restartNeeded;
        }).catch(() => {});
    }

    // Main quits the usual way, so the editor still asks about unsaved changes
    // first. Close Settings so it isn't left open if the user cancels.
    function restartNow() {
        close();
        void window.electronApp!.relaunch().catch(() => {});
    }

    function handleStartTabChange(e: Event) {
        startTab = (e.target as HTMLSelectElement).value as "play" | "create";
        void window.electronApp!.startTab.set(startTab).catch(() => {});
    }

    function displayName(code: string): string {
        let name: string;
        try {
            name = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;
        } catch {
            name = code;
        }
        // CLDR autonyms aren't capitalized for every language (e.g. "español"),
        // but this list is presented like a proper-noun menu ("English", "Deutsch"),
        // so normalize every entry to match.
        return name.charAt(0).toUpperCase() + name.slice(1);
    }

    function close() {
        settingsModalOpen.set(false);
    }

    function onBackdropClick(e: MouseEvent) {
        if (e.target === e.currentTarget) close();
    }

    function handleKeydown(e: KeyboardEvent) {
        if (e.key === "Escape") close();
    }

    // A language change affects ~200 t()-driven strings across the whole app;
    // reloading is simpler and cheaper than threading live reactivity through
    // every call site for a rarely-touched setting (see i18n/index.ts).
    async function handleLanguageChange(e: Event) {
        const code = (e.target as HTMLSelectElement).value;
        await setLocale(code);
        window.location.reload();
    }

    // Unlike language, a theme change applies live — the .dark class and
    // color-scheme toggle take effect immediately, no reload needed.
    function handleThemeChange(e: Event) {
        setTheme((e.target as HTMLSelectElement).value as ThemePreference);
    }
</script>

{#if $settingsModalOpen}
    <div
        bind:this={dialogEl}
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        class="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4"
        onclick={onBackdropClick}
        onkeydown={handleKeydown}
        {@attach trapFocus}
    >
        <div class="card bg-surface-50-950 rounded-xl shadow-xl w-full max-w-80 p-6 flex flex-col gap-4">
            <div class="flex items-center justify-between">
                <h2 class="text-base font-semibold">{t("settingsModal.title")}</h2>
                <button class="btn btn-xs preset-tonal" onclick={close}>{t("common.close")}</button>
            </div>

            <div class="flex flex-col gap-1">
                <label for="settings-language" class="text-xs text-surface-600-400">{t("settingsModal.language")}</label>
                <select
                    id="settings-language"
                    class="select bg-surface-50-950 px-2 py-1 text-sm"
                    value={$locale}
                    onchange={handleLanguageChange}
                >
                    {#each SUPPORTED_LOCALES as code (code)}
                        <option value={code}>{displayName(code)}</option>
                    {/each}
                </select>
            </div>

            <div class="flex flex-col gap-1">
                <label for="settings-theme" class="text-xs text-surface-600-400">{t("settingsModal.theme")}</label>
                <select
                    id="settings-theme"
                    class="select bg-surface-50-950 px-2 py-1 text-sm"
                    value={$theme}
                    onchange={handleThemeChange}
                >
                    <option value="light">{t("settingsModal.themeLight")}</option>
                    <option value="dark">{t("settingsModal.themeDark")}</option>
                    <option value="system">{t("settingsModal.themeSystem")}</option>
                </select>
            </div>

            {#if isDesktop}
                <div class="flex flex-col gap-1">
                    <label for="settings-start-tab" class="text-xs text-surface-600-400">{t("settingsModal.startTab")}</label>
                    <select
                        id="settings-start-tab"
                        class="select bg-surface-50-950 px-2 py-1 text-sm"
                        value={startTab}
                        onchange={handleStartTabChange}
                    >
                        <option value="play">{t("homeTabs.play")}</option>
                        <option value="create">{t("homeTabs.create")}</option>
                    </select>
                </div>
            {/if}

            <div class="flex flex-col gap-1">
                <Switch
                    checked={$defaultCodeView}
                    onCheckedChange={(e) => setDefaultCodeView(e.checked)}
                >
                    <Switch.Control class="shrink-0"><Switch.Thumb /></Switch.Control>
                    <Switch.HiddenInput />
                    <Switch.Label class="text-xs text-surface-600-400">{t("settingsModal.defaultCodeView")}</Switch.Label>
                </Switch>
            </div>

            <!-- Browser only: the desktop app keeps games in real files, not local drafts. -->
            {#if !isDesktop}
                <div class="flex flex-col gap-1">
                    <Switch
                        checked={$warnBeforeCloseWithoutBackup}
                        onCheckedChange={(e) => setWarnBeforeCloseWithoutBackup(e.checked)}
                    >
                        <Switch.Control class="shrink-0"><Switch.Thumb /></Switch.Control>
                        <Switch.HiddenInput />
                        <Switch.Label class="text-xs text-surface-600-400">{t("settingsModal.warnCloseWithoutBackup")}</Switch.Label>
                    </Switch>
                    <p class="text-xs text-surface-600-400">{t("settingsModal.warnCloseWithoutBackupHint")}</p>
                </div>
            {/if}

            {#if isDesktop}
                <div class="flex flex-col gap-1">
                    <Switch
                        checked={hardwareAcceleration}
                        onCheckedChange={(e) => handleHardwareAccelerationChange(e.checked)}
                    >
                        <Switch.Control class="shrink-0"><Switch.Thumb /></Switch.Control>
                        <Switch.HiddenInput />
                        <Switch.Label class="text-xs text-surface-600-400">{t("settingsModal.hardwareAcceleration")}</Switch.Label>
                    </Switch>
                    <p class="text-xs text-surface-600-400">{t("settingsModal.hardwareAccelerationHint")}</p>
                </div>
                {#if forceX11Available}
                    <div class="flex flex-col gap-1">
                        <Switch
                            checked={forceX11}
                            onCheckedChange={(e) => handleForceX11Change(e.checked)}
                        >
                            <Switch.Control class="shrink-0"><Switch.Thumb /></Switch.Control>
                            <Switch.HiddenInput />
                            <Switch.Label class="text-xs text-surface-600-400">{t("settingsModal.forceX11")}</Switch.Label>
                        </Switch>
                        <p class="text-xs text-surface-600-400">{t("settingsModal.forceX11Hint")}</p>
                    </div>
                {/if}
                {#if restartNeeded}
                    <button class="btn btn-xs preset-filled-primary-500 self-start" onclick={restartNow}>
                        {t("settingsModal.restartNow")}
                    </button>
                {/if}
            {/if}

            <p class="text-xs text-surface-600-400 select-text">
                {displayVersion ? t("settingsModal.version", { version: displayVersion }) : t("settingsModal.versionDev")}
            </p>
        </div>
    </div>
{/if}
