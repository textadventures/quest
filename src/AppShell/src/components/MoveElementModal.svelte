<script lang="ts">
    import { getMovePossibleParents, treeNodes } from "#lib/editor-store.js";
    import { t } from "#lib/i18n/index.js";
    import { trapFocus } from "#lib/attachments/trapFocus.js";
    import Combobox from "#components/Combobox.svelte";
    import type { ControlOption } from "#lib/types.js";

    interface Props {
        elementKey: string;
        onconfirm: (parent: string) => void;
        oncancel: () => void;
    }

    const { elementKey, onconfirm, oncancel }: Props = $props();

    // "_objects"/"_walkthrough" un-parent the element back to the top level (mirrors
    // MoveElement's own special-casing of those keys) — offered first regardless of
    // what GetMovePossibleParents itself returns, unless the element is already at the
    // top level (its tree parent is a header). Which sentinel applies depends on the
    // moved element's own type.
    let node = $derived($treeNodes.find(n => n.key === elementKey));
    let topLevelKey = $derived(node?.nodeType === "walkthrough" ? "_walkthrough" : "_objects");
    let isTopLevel = $derived($treeNodes.find(n => n.key === node?.parent)?.nodeType === "header");
    // Commands, verbs and turn scripts usually have generated keys ("k12"), so name them
    // the way the tree does ("Command: debug").
    let displayName = $derived(node?.text ?? elementKey);
    // A command, verb or turn script only runs in a room or object, never in a dialogue
    // page, and the tree doesn't offer to add one to a page either.
    let excludePages = $derived(node?.nodeType === "command" || node?.nodeType === "verb" || node?.nodeType === "turnscript");
    let pageKeys = $derived(new Set($treeNodes.filter(n => n.nodeType === "page").map(n => n.key)));
    let options: ControlOption[] = $derived([
        ...(isTopLevel ? [] : [{ value: topLevelKey, label: t("moveElementModal.topLevel") }]),
        ...getMovePossibleParents(elementKey)
            .filter(name => !excludePages || !pageKeys.has(name))
            .map(name => ({ value: name, label: name })),
    ]);

    let target = $state("");
    let dialogEl = $state<HTMLDivElement>();
    $effect(() => { dialogEl?.focus(); });

    function handleKeydown(e: KeyboardEvent) {
        if (e.key === "Enter" && target) {
            e.preventDefault();
            confirm();
        }
        if (e.key === "Escape") oncancel();
    }

    function onBackdropClick(e: MouseEvent) {
        if (e.target === e.currentTarget) oncancel();
    }

    function confirm() {
        if (!target) return;
        onconfirm(target);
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
    {@attach trapFocus}
>
    <div class="card bg-surface-50-950 rounded-xl shadow-xl w-full max-w-80 p-6 flex flex-col gap-4">
        <h2 class="text-base font-semibold break-all">{t("moveElementModal.heading", { name: displayName })}</h2>

        <div class="flex flex-col gap-1">
            <span class="text-xs text-surface-600-400">{t("moveElementModal.newParentLabel")}</span>
            <Combobox
                {options}
                value={target}
                onchange={(v) => { target = v; }}
                class="input bg-surface-50-950 px-2 py-1 text-sm w-full"
            />
        </div>

        <div class="flex justify-end gap-2">
            <button class="btn btn-xs preset-tonal" onclick={oncancel}>{t("common.cancel")}</button>
            <button
                class="btn btn-xs preset-filled-primary-500"
                onclick={confirm}
                disabled={!target}
            >
                {t("moveElementModal.moveButton")}
            </button>
        </div>
    </div>
</div>
