<script lang="ts">
    import { addListItem, removeListItem, updateListItem, recordWalkthrough, playWalkthrough, walkthroughOutputs, acceptWalkthroughOutput, branchWalkthrough, recordingWalkthroughs } from "#lib/editor-store.js";
    import { t, tPlural } from "#lib/i18n/index.js";
    import GitBranch from "@lucide/svelte/icons/git-branch";

    interface Props {
        elementKey: string;
        attribute: string;
        value: string | null;
        addPrompt?: string;
        isWalkthrough?: boolean;
    }

    let { elementKey, attribute, value, addPrompt = t("listEditor.defaultAddPrompt"), isWalkthrough = false }: Props = $props();

    let items = $derived.by<{key: string, value: string}[]>(() => {
        try { return JSON.parse(value ?? "[]"); } catch { return []; }
    });

    // A walkthrough's last Play, compared with its recorded output (#3320): shown only while its
    // steps are the ones that ran, as an edit since makes it out of date.
    let output = $derived.by(() => {
        const result = isWalkthrough ? $walkthroughOutputs[elementKey] : undefined;
        if (!result) return null;
        const steps = items.map(item => item.value.trim());
        return steps.length === result.steps.length && steps.every((step, i) => step === result.steps[i]) ? result : null;
    });
    let changedKey = $derived(output?.changedStep != null ? items[output.changedStep]?.key ?? null : null);

    // Set by Branch from here until the steps shown change: the list keeps showing the steps from
    // before the branch while the editor selects the new branch, and a step's index there is out
    // of date.
    let branchedFrom = $state<string | null>(null);
    let canBranch = $derived(isWalkthrough && branchedFrom !== value && !$recordingWalkthroughs.has(elementKey));

    function onBranch(index: number) {
        branchedFrom = value;
        if (!branchWalkthrough(elementKey, index)) branchedFrom = null;
    }

    let editingItem = $state<{key: string, value: string} | null>(null);
    let newItemValue = $state("");

    function commitEdit() {
        if (editingItem) {
            updateListItem(elementKey, attribute, editingItem.key, editingItem.value);
            editingItem = null;
        }
    }

    function onAdd() {
        if (newItemValue.trim()) {
            addListItem(elementKey, attribute, newItemValue.trim());
            newItemValue = "";
        }
    }

    // A single-line input would run several pasted lines together, so a multi-line paste - such as
    // the steps from a player's bug report - adds each line as an item of its own.
    function onPaste(e: ClipboardEvent) {
        const lines = (e.clipboardData?.getData("text") ?? "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        if (lines.length < 2) return;
        e.preventDefault();
        for (const line of lines) addListItem(elementKey, attribute, line);
        newItemValue = "";
    }
</script>

<div class="flex flex-col gap-1 w-full">
    {#if isWalkthrough}
        <div class="flex justify-end gap-1 mb-1">
            <button
                type="button"
                class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5"
                onclick={() => playWalkthrough(elementKey)}
                disabled={items.length === 0}
                title={t("listEditor.playTitle")}
            >▶ {t("listEditor.playButton")}</button>
            <button
                type="button"
                class="btn btn-xs preset-outlined-error-500 text-xs px-2 py-0.5"
                onclick={() => recordWalkthrough(elementKey)}
                title={t("listEditor.recordTitle")}
            >● {t("listEditor.recordButton")}</button>
        </div>
        {#if output}
            <div class="text-xs rounded px-2 py-1 mb-1 {output.changedStep != null ? "preset-tonal-error" : "preset-tonal-surface"}" role="status" data-walkthrough-output>
                {#if output.changedStep != null}
                    <p>{t("listEditor.outputChanged", { step: output.changedStep + 1, text: output.steps[output.changedStep] })}</p>
                    <details class="mt-1">
                        <summary class="cursor-pointer">{t("listEditor.outputCompare")}</summary>
                        <p class="mt-1 font-semibold">{t("listEditor.outputRecorded")}</p>
                        <pre class="whitespace-pre-wrap" data-output-recorded>{output.recorded || t("listEditor.outputNone")}</pre>
                        <p class="mt-1 font-semibold">{t("listEditor.outputNow")}</p>
                        <pre class="whitespace-pre-wrap" data-output-now>{output.actual || t("listEditor.outputNone")}</pre>
                    </details>
                {:else if !output.completed}
                    <p>{t("listEditor.outputNotCompleted")}</p>
                {:else if output.unrecorded > 0}
                    <p>{output.hadRecordedOutput
                        ? tPlural("listEditor.outputUnrecorded", output.unrecorded)
                        : t("listEditor.outputNoneRecorded")}</p>
                {:else}
                    <p>{t("listEditor.outputSame")}</p>
                {/if}
                {#if output.entries && (output.changedStep != null || output.unrecorded > 0)}
                    <button
                        type="button"
                        class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5 mt-1"
                        onclick={() => acceptWalkthroughOutput(elementKey)}
                        title={t("listEditor.acceptOutputTitle")}
                    >{t("listEditor.acceptOutput")}</button>
                {/if}
            </div>
        {/if}
    {/if}
    {#each items as item, index (item.key)}
        <div class="flex items-center gap-1 {item.key === changedKey ? "border-l-2 border-error-500 pl-1" : ""}" data-output-changed={item.key === changedKey ? "" : undefined}>
            {#if editingItem?.key === item.key}
                <input
                    type="text"
                    autocapitalize="off"
                    class="input text-xs py-0.5 px-1.5 flex-1"
                    value={editingItem.value}
                    oninput={(e) => { if (editingItem) editingItem.value = (e.target as HTMLInputElement).value; }}
                    onkeydown={(e) => {
                        if (e.key === "Enter") commitEdit();
                        else if (e.key === "Escape") editingItem = null;
                    }}
                    onblur={commitEdit}
                />
            {:else}
                <button
                    type="button"
                    class="text-xs flex-1 text-left px-1.5 py-0.5 hover:text-primary-600-400"
                    onclick={() => { editingItem = { key: item.key, value: item.value }; }}
                >{item.value}</button>
            {/if}
            {#if isWalkthrough && index < items.length - 1}
                <!-- Branch from here (#3320). Not on the last step: branching there is adding a sub-walkthrough. -->
                <button
                    type="button"
                    class="btn btn-xs preset-outlined-surface-500 text-xs px-1.5 py-0.5"
                    title={$recordingWalkthroughs.has(elementKey) ? t("listEditor.branchWhileRecording") : t("listEditor.branchTitle")}
                    aria-label={t("listEditor.branch")}
                    data-branch-step
                    disabled={!canBranch}
                    onclick={() => onBranch(index)}
                ><GitBranch size={12} aria-hidden="true" /></button>
            {/if}
            <button
                type="button"
                class="btn btn-xs preset-outlined-error-500 text-xs px-1.5 py-0.5"
                title={t("common.delete")}
                aria-label={t("common.delete")}
                onclick={() => removeListItem(elementKey, attribute, item.key)}
            >✕</button>
        </div>
    {/each}
    <div class="flex items-center gap-1 mt-0.5">
        <input
            type="text"
            autocapitalize="off"
            class="input text-xs py-0.5 px-1.5 flex-1"
            placeholder={addPrompt}
            data-staging
            bind:value={newItemValue}
            onkeydown={(e) => { if (e.key === "Enter") onAdd(); }}
            onpaste={onPaste}
        />
        <button
            type="button"
            class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5"
            onclick={onAdd}
        >{t("common.add")}</button>
    </div>
</div>
