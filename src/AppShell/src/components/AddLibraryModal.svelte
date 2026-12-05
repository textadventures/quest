<script lang="ts">
    import { assets, treeNodes, uploadAsset, gameFilename, listSafeModeLibraryFiles } from "#lib/editor-store.js";
    import { confirmDialog } from "#lib/confirm.js";
    import { t } from "#lib/i18n/index.js";
    import { trapFocus } from "#lib/actions/trapFocus.js";
    import FileIcon from "@lucide/svelte/icons/file";

    interface Props {
        onconfirm: (filename: string) => void;
        oncancel: () => void;
    }

    const { onconfirm, oncancel }: Props = $props();

    let filename = $state("");
    let uploading = $state(false);
    let error = $state("");
    // Why the game's folder couldn't be listed. Kept apart from `error`, which an upload clears.
    let listError = $state("");
    const errorText = (err: unknown) => err instanceof Error ? err.message : String(err);
    let inputEl: HTMLInputElement;

    // .aslx files already pointed to by another Included Library — each library element needs
    // its own file (filename is locked once set; see CoreEditorIncludedLibrary's
    // <lockedaftercreate/>), so uploading the same name here would silently overwrite that
    // element's content out from under it. An Included Library node's tree label is exactly its
    // filename (EditorController.GetDisplayName), so this needs no extra bridge call.
    // Lower case, like existingAssets below: on a case-insensitive disk Helper.aslx is helper.aslx.
    let alreadyUsed = $derived(new Set($treeNodes.filter(n => n.nodeType === "include").map(n => n.text.toLowerCase())));

    // Files the game already has, compared case-insensitively, since the folder a game lives in
    // may well be on a case-insensitive disk.
    let existingAssets = $derived(new Set($assets.map(a => a.key.toLowerCase())));

    // The .aslx files next to the game, which $assets leaves out in a folder: they may be other
    // games (#3262). Lower case, like existingAssets.
    // Nothing can be added if the folder can't be read, since then there's no telling what an
    // upload would write over.
    let libraryFiles = $state<Set<string> | null>(null);
    const libraryFilesLoaded = listSafeModeLibraryFiles().then(names => {
        libraryFiles = new Set(names.map(n => n.toLowerCase()));
    }, err => {
        listError = errorText(err);
    });

    function isOwnGame(filename: string): boolean {
        return !!$gameFilename && filename.toLowerCase() === $gameFilename.toLowerCase();
    }

    function isTaken(filename: string): boolean {
        const lower = filename.toLowerCase();
        return existingAssets.has(lower) || !!libraryFiles?.has(lower);
    }

    let dialogEl = $state<HTMLDivElement>();
    $effect(() => { dialogEl?.focus(); });

    async function handleUpload(e: Event) {
        const target = e.target as HTMLInputElement;
        const file = target.files?.[0];
        target.value = "";
        if (!file) return;
        await libraryFilesLoaded;
        if (!libraryFiles) return; // The folder couldn't be read; listError says so.
        if (isOwnGame(file.name)) {
            error = t("addLibraryModal.ownGameError", { name: file.name });
            return;
        }
        if (alreadyUsed.has(file.name.toLowerCase())) {
            error = t("addLibraryModal.alreadyUsedError", { name: file.name });
            return;
        }
        error = "";
        if (isTaken(file.name) && !(await confirmDialog(
            t("addLibraryModal.replaceConfirm", { name: file.name }),
            { confirmLabel: t("addLibraryModal.replace"), danger: true },
        ))) return;
        uploading = true;
        try {
            await uploadAsset(file);
            filename = file.name;
        } catch (err) {
            error = errorText(err);
        } finally {
            uploading = false;
        }
    }

    function handleKeydown(e: KeyboardEvent) {
        if (e.key === "Escape") oncancel();
    }

    function onBackdropClick(e: MouseEvent) {
        if (e.target === e.currentTarget) oncancel();
    }

    function confirm() {
        if (!filename || uploading) return;
        onconfirm(filename);
    }
</script>

<div
    bind:this={dialogEl}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    class="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4"
    onclick={onBackdropClick}
    onkeydown={handleKeydown}
    use:trapFocus
>
    <div class="card bg-surface-50-950 rounded-xl shadow-xl w-full max-w-96 p-6 flex flex-col gap-4">
        <h2 class="text-base font-semibold">{t("addLibraryModal.title")}</h2>

        <div class="flex flex-col gap-1">
            <span class="text-xs text-surface-600-400">
                {t("addLibraryModal.helpText")}
            </span>
            <div class="flex items-center gap-1.5 min-w-0">
                {#if filename}
                    <span class="shrink-0 opacity-70"><FileIcon size={14} aria-hidden="true" /></span>
                    <span class="text-xs truncate flex-1 min-w-0" title={filename}>{filename}</span>
                {:else}
                    <span class="text-xs text-surface-600-400 flex-1 min-w-0">{t("addLibraryModal.noFileChosen")}</span>
                {/if}
                <button
                    type="button"
                    class="btn btn-xs preset-outlined-primary-500 text-xs px-1.5 py-0.5 whitespace-nowrap shrink-0"
                    onclick={() => inputEl.click()}
                    disabled={uploading}
                >{uploading ? t("assetManager.uploading") : filename ? t("addLibraryModal.change") : t("assetManager.upload")}</button>
                <input bind:this={inputEl} type="file" accept=".aslx,.xml" class="hidden" onchange={handleUpload} />
            </div>
            {#if listError}<p class="text-xs text-error-600-400">{listError}</p>{/if}
            {#if error}<p class="text-xs text-error-600-400">{error}</p>{/if}
        </div>

        <div class="flex justify-end gap-2">
            <button class="btn btn-xs preset-tonal" onclick={oncancel}>{t("common.cancel")}</button>
            <button
                class="btn btn-xs preset-filled-primary-500"
                onclick={confirm}
                disabled={!filename || uploading}
            >
                {t("elementAdders.library")}
            </button>
        </div>
    </div>
</div>
