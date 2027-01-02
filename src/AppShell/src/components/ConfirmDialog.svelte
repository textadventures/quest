<script lang="ts">
    import { dialogState } from "#lib/confirm.js";
    import { trapFocus } from "#lib/attachments/trapFocus.js";

    let dialogEl = $state<HTMLDivElement>();
    $effect(() => { if ($dialogState) dialogEl?.focus(); });

    function respond(result: unknown) {
        $dialogState?.resolve(result);
        dialogState.set(null);
    }

    // The last choice is treated as the primary/default action (filled button, rightmost) —
    // matches how the 2-choice confirmDialog() wrapper orders [cancel, confirm].
    function handleKeydown(e: KeyboardEvent) {
        if (!$dialogState) return;
        if (e.key === "Escape") respond(null);
        if (e.key === "Enter") {
            e.preventDefault();
            respond($dialogState.choices.at(-1)?.value);
        }
    }

    function onBackdropClick(e: MouseEvent) {
        if (e.target === e.currentTarget) respond(null);
    }
</script>

{#if $dialogState}
    {const state = $derived($dialogState);}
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
        <div class="card bg-surface-50-950 rounded-xl shadow-xl w-full max-w-sm p-6 flex flex-col gap-4">
            <p class="text-sm whitespace-pre-line">{state.message}</p>

            <div class="flex flex-wrap justify-end gap-2">
                {#each state.choices as choice, i (choice.label)}
                    {const isPrimary = $derived(i === state.choices.length - 1);}
                    <button
                        class={`btn btn-xs ${isPrimary ? (choice.danger ? "preset-filled-error-500" : "preset-filled-primary-500") : "preset-tonal"}`}
                        onclick={() => respond(choice.value)}
                    >{choice.label}</button>
                {/each}
            </div>
        </div>
    </div>
{/if}
