<script lang="ts">
    import { assets, treeNodes, uploadAsset, uniqueAssetName, putAssetText, gameFilename, listSafeModeLibraryFiles } from "#lib/editor-store.js";
    import { confirmDialog } from "#lib/confirm.js";
    import { isLibraryFilename } from "#lib/filesystem/types.js";
    import { t } from "#lib/i18n/index.js";
    import { trapFocus } from "#lib/attachments/trapFocus.js";
    import FileIcon from "@lucide/svelte/icons/file";

    interface Props {
        onconfirm: (filename: string) => void;
        oncancel: () => void;
    }

    const { onconfirm, oncancel }: Props = $props();

    // The skeleton a new library starts from, as the docs' "Put your type in a library" shows it:
    // the XML declaration lets an outside XML validator check the file if it ever won't load.
    const NEW_LIBRARY_CONTENT = '<?xml version="1.0"?>\n<library>\n</library>\n';

    // "new" creates an empty library file next to the game, "upload" adds an existing one.
    let mode = $state<"new" | "upload">("new");

    // Pre-filled with a free filename so accepting the default just works.
    const defaultName = uniqueAssetName("library.aslx");
    let newName = $state(defaultName);

    let uploadedName = $state("");
    let busy = $state(false);
    let error = $state("");
    // Why the game's folder couldn't be listed. Kept apart from `error`, which picking a mode clears.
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

    // A new library must not overwrite any file the game already has, library or not. Compared
    // case-insensitively, since the folder a game lives in may well be on a case-insensitive disk.
    let existingAssets = $derived(new Set($assets.map(a => a.key.toLowerCase())));

    // The .aslx files next to the game, which $assets leaves out in a folder: they may be other
    // games (#3262). Lower case, like existingAssets.
    // Nothing can be added until they're known, and nothing at all if the folder can't be read,
    // since then there's no telling what a new file would write over.
    let libraryFiles = $state<Set<string> | null>(null);
    const libraryFilesLoaded = listSafeModeLibraryFiles().then(names => {
        libraryFiles = new Set(names.map(n => n.toLowerCase()));
        // The default name was picked before these were known.
        if (newName === defaultName && (isTaken(defaultName) || isOwnGame(defaultName))) newName = freeLibraryName();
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

    function freeLibraryName(): string {
        let i = 1;
        while (isTaken(`library${i}.aslx`) || isOwnGame(`library${i}.aslx`)) i++;
        return `library${i}.aslx`;
    }

    // The filename a new library will get: what was typed, with ".aslx" added if it has no
    // library extension of its own.
    let newFilename = $derived.by(() => {
        const name = newName.trim();
        if (!name) return "";
        return isLibraryFilename(name) ? name : `${name}.aslx`;
    });

    let newNameError = $derived.by(() => {
        if (!newFilename) return "";
        if (/[/\\]/.test(newFilename)) return t("addLibraryModal.invalidNameError");
        if (isOwnGame(newFilename)) return t("addLibraryModal.ownGameError", { name: newFilename });
        if (alreadyUsed.has(newFilename.toLowerCase())) return t("addLibraryModal.alreadyUsedError", { name: newFilename });
        if (isTaken(newFilename)) return t("addLibraryModal.fileExistsError", { name: newFilename });
        return "";
    });

    let canConfirm = $derived(!busy && (mode === "new" ? !!libraryFiles && !!newFilename && !newNameError : !!uploadedName));

    let dialogEl = $state<HTMLDivElement>();
    $effect(() => { dialogEl?.focus(); });

    async function handleUpload(e: Event) {
        const target = e.target as HTMLInputElement;
        const file = target.files?.[0];
        target.value = "";
        if (!file) return;
        mode = "upload";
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
        busy = true;
        try {
            await uploadAsset(file);
            uploadedName = file.name;
        } catch (err) {
            error = errorText(err);
        } finally {
            busy = false;
        }
    }

    function handleKeydown(e: KeyboardEvent) {
        if (e.key === "Escape") oncancel();
    }

    function onBackdropClick(e: MouseEvent) {
        if (e.target === e.currentTarget) oncancel();
    }

    async function confirm() {
        if (!canConfirm) return;
        if (mode === "upload") {
            onconfirm(uploadedName);
            return;
        }
        busy = true;
        error = "";
        try {
            const filename = newFilename;
            await putAssetText(filename, NEW_LIBRARY_CONTENT, "application/xml");
            onconfirm(filename);
        } catch (err) {
            error = errorText(err);
        } finally {
            busy = false;
        }
    }
</script>

<div
    bind:this={dialogEl}
    role="dialog"
    aria-modal="true"
    aria-labelledby="add-library-title"
    tabindex="-1"
    class="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4"
    onclick={onBackdropClick}
    onkeydown={handleKeydown}
    {@attach trapFocus}
>
    <div class="card bg-surface-50-950 rounded-xl shadow-xl w-full max-w-96 p-6 flex flex-col gap-4">
        <h2 id="add-library-title" class="text-base font-semibold">{t("addLibraryModal.title")}</h2>

        <fieldset class="flex flex-col gap-3" disabled={busy}>
            <legend class="sr-only">{t("addLibraryModal.title")}</legend>

            <div class="flex flex-col gap-1">
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="radio" name="add-library-mode" value="new" bind:group={mode} onchange={() => (error = "")} />
                    <span class="font-medium">{t("addLibraryModal.newOption")}</span>
                </label>
                {#if mode === "new"}
                    <div class="flex flex-col gap-1 pl-6">
                        <span class="text-xs text-surface-600-400">{t("addLibraryModal.newHelpText")}</span>
                        <input
                            type="text"
                            class="input text-xs px-2 py-1"
                            aria-label={t("addLibraryModal.filenameLabel")}
                            bind:value={newName}
                            onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); void confirm(); } }}
                            spellcheck="false"
                            autocomplete="off"
                        />
                        {#if newNameError}<p class="text-xs text-error-600-400">{newNameError}</p>{/if}
                    </div>
                {/if}
            </div>

            <div class="flex flex-col gap-1">
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="radio" name="add-library-mode" value="upload" bind:group={mode} onchange={() => (error = "")} />
                    <span class="font-medium">{t("addLibraryModal.uploadOption")}</span>
                </label>
                <!-- The file input stays in the DOM whichever option is picked, and choosing a file
                     switches to "upload", so a file can be handed to it directly. -->
                <input bind:this={inputEl} type="file" accept=".aslx,.xml" class="hidden" onchange={handleUpload} />
                {#if mode === "upload"}
                    <div class="flex flex-col gap-1 pl-6">
                        <span class="text-xs text-surface-600-400">{t("addLibraryModal.helpText")}</span>
                        <div class="flex items-center gap-1.5 min-w-0">
                            {#if uploadedName}
                                <span class="shrink-0 opacity-70"><FileIcon size={14} aria-hidden="true" /></span>
                                <span class="text-xs truncate flex-1 min-w-0" title={uploadedName}>{uploadedName}</span>
                            {:else}
                                <span class="text-xs text-surface-600-400 flex-1 min-w-0">{t("addLibraryModal.noFileChosen")}</span>
                            {/if}
                            <button
                                type="button"
                                class="btn btn-xs preset-outlined-primary-500 text-xs px-1.5 py-0.5 whitespace-nowrap shrink-0"
                                onclick={() => inputEl.click()}
                            >{busy ? t("assetManager.uploading") : uploadedName ? t("addLibraryModal.change") : t("assetManager.upload")}</button>
                        </div>
                    </div>
                {/if}
            </div>
        </fieldset>

        {#if listError}<p class="text-xs text-error-600-400">{listError}</p>{/if}
        {#if error}<p class="text-xs text-error-600-400">{error}</p>{/if}

        <div class="flex justify-end gap-2">
            <button class="btn btn-xs preset-tonal" onclick={oncancel}>{t("common.cancel")}</button>
            <button
                class="btn btn-xs preset-filled-primary-500"
                onclick={confirm}
                disabled={!canConfirm}
            >
                {t("elementAdders.library")}
            </button>
        </div>
    </div>
</div>
