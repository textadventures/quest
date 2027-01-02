<!-- The text processor toolbar above a richtext textarea (an object's Description, a verb's
     "Print a message", ...): Bold/Italic/Underline/Page Link buttons, an "Insert" menu for the
     other {...} commands, and a link to the text processor docs. Edits the textarea with the
     given id in place, then reports its new value through onchange. -->
<script lang="ts">
    import { isGamebook, getObjectNames, getExitNames, getPageNames } from "#lib/editor-store.js";
    import { t } from "#lib/i18n/index.js";
    import { docsUrlForPath } from "#lib/docs-links.js";
    import type { ControlOption, TextProcessorCommand } from "#lib/types.js";
    import Bold from "@lucide/svelte/icons/bold";
    import Italic from "@lucide/svelte/icons/italic";
    import Underline from "@lucide/svelte/icons/underline";
    import Repeat1 from "@lucide/svelte/icons/repeat-1";
    import LinkIcon from "@lucide/svelte/icons/link";
    import Terminal from "@lucide/svelte/icons/terminal";
    import LogOut from "@lucide/svelte/icons/log-out";
    import GitBranch from "@lucide/svelte/icons/git-branch";
    import GitFork from "@lucide/svelte/icons/git-fork";
    import MapPin from "@lucide/svelte/icons/map-pin";
    import MapPinOff from "@lucide/svelte/icons/map-pin-off";
    import Dices from "@lucide/svelte/icons/dices";
    import ImageIcon from "@lucide/svelte/icons/image";
    import BookOpen from "@lucide/svelte/icons/book-open";
    import CircleQuestionMark from "@lucide/svelte/icons/circle-question-mark";
    import ChevronDown from "@lucide/svelte/icons/chevron-down";
    import ListPlus from "@lucide/svelte/icons/list-plus";
    import DropdownMenu from "./DropdownMenu.svelte";
    import type { DropdownMenuItem } from "./DropdownMenu.svelte";
    import LinkPickerModal from "./LinkPickerModal.svelte";

    let { commands, textareaId, onchange }: {
        commands: TextProcessorCommand[];
        textareaId: string;
        onchange: (value: string) => void;
    } = $props();

    function getTextarea(): HTMLTextAreaElement | null {
        return document.getElementById(textareaId) as HTMLTextAreaElement | null;
    }

    // Keyed by insertBefore (Quest syntax, stable across locales) rather than cmd.command
    // (a localized caption) so the toolbar icons/grouping don't depend on the editor language.
    // These commands stay as always-visible buttons instead of going in the "Insert" dropdown:
    // Bold/Italic/Underline as the most-reached-for formatting, and Page Link since linking
    // between pages is the core authoring action in a gamebook. Page Link is registered for
    // text adventures too (CoreEditor.aslx's {page: entry), so it is pinned in both modes.
    const PINNED_ICONS: Record<string, typeof Bold | undefined> = {
        "<b>": Bold,
        "<i>": Italic,
        "<u>": Underline,
        "{page:": BookOpen,
    };
    const INSERT_MENU_GROUPS: Record<string, { group: string; icon: typeof Bold }> = {
        "{object:": { group: "Links", icon: LinkIcon },
        "{command:": { group: "Links", icon: Terminal },
        "{exit:": { group: "Links", icon: LogOut },
        "{if ": { group: "Conditions", icon: GitBranch },
        "{if not ": { group: "Conditions", icon: GitFork },
        "{here ": { group: "Conditions", icon: MapPin },
        "{nothere ": { group: "Conditions", icon: MapPinOff },
        "{once:": { group: "Other", icon: Repeat1 },
        "{random:": { group: "Other", icon: Dices },
        "{img:": { group: "Other", icon: ImageIcon },
    };
    const INSERT_MENU_GROUP_ORDER = ["Links", "Conditions", "Other", "More"];

    function insertTextProcessorText(insertBefore: string, insertAfter: string) {
        const textarea = getTextarea();
        if (!textarea) return;
        const start = textarea.selectionStart ?? 0;
        const end = textarea.selectionEnd ?? 0;
        const selectedText = textarea.value.substring(start, end);
        textarea.value = textarea.value.substring(0, start) + insertBefore + selectedText + insertAfter + textarea.value.substring(end);
        textarea.selectionStart = start + insertBefore.length;
        textarea.selectionEnd = start + insertBefore.length + selectedText.length;
        textarea.focus();
        onchange(textarea.value);
    }

    function insertComposedText(range: { start: number; end: number }, text: string) {
        const textarea = getTextarea();
        if (!textarea) return;
        textarea.value = textarea.value.substring(0, range.start) + text + textarea.value.substring(range.end);
        const cursor = range.start + text.length;
        textarea.selectionStart = cursor;
        textarea.selectionEnd = cursor;
        textarea.focus();
        onchange(textarea.value);
    }

    // Commands whose insertBefore appears here need a target picked from a list (or an asset
    // upload) rather than just wrapping the selection in fixed markup — matches the `source`
    // hint the old Quest 5 editor used to decide when to pop up a picker dialog. Keyed by
    // insertBefore for the same locale-independence reason as PINNED_ICONS/INSERT_MENU_GROUPS.
    interface LinkCommandConfig {
        kind: "objects" | "exits" | "pages" | "images";
        textMode: "none" | "optional" | "required";
        targetLabel: string;
        textLabel?: string;
        format: (target: string, text: string) => string;
    }
    const LINK_COMMANDS: Record<string, LinkCommandConfig> = {
        "{object:": {
            kind: "objects", textMode: "optional", targetLabel: t("addElementModal.labels.object"),
            format: (target, text) => (text ? `{object:${target}:${text}}` : `{object:${target}}`),
        },
        "{exit:": {
            kind: "exits", textMode: "none", targetLabel: t("propertyEditor.linkTargetLabels.exit"),
            format: (target) => `{exit:${target}}`,
        },
        "{here ": {
            kind: "objects", textMode: "required", targetLabel: t("addElementModal.labels.object"), textLabel: t("propertyEditor.linkTextToShow"),
            format: (target, text) => `{here ${target}:${text}}`,
        },
        "{nothere ": {
            kind: "objects", textMode: "required", targetLabel: t("addElementModal.labels.object"), textLabel: t("propertyEditor.linkTextToShow"),
            format: (target, text) => `{nothere ${target}:${text}}`,
        },
        "{img:": {
            kind: "images", textMode: "none", targetLabel: t("propertyEditor.linkTargetLabels.image"),
            format: (target) => `{img:${target}}`,
        },
        "{page:": {
            kind: "pages", textMode: "optional", targetLabel: t("addElementModal.labels.page"),
            format: (target, text) => (text ? `{page:${target}:${text}}` : `{page:${target}}`),
        },
    };

    interface ActiveLinkCommand {
        title: string;
        config: LinkCommandConfig;
        options: ControlOption[];
        initialText: string;
        range: { start: number; end: number };
    }
    // Closing the picker leaves activeLinkCommand as it is. The picker's props read from it, and
    // they're still read while the picker is being removed: that takes the focus off its target
    // box, whose blur handler looks up its options.
    let activeLinkCommand = $state<ActiveLinkCommand | null>(null);
    let linkPickerOpen = $state(false);

    // Entry point for every toolbar/menu command: link commands (see LINK_COMMANDS) open the
    // picker modal, everything else keeps the old immediate wrap-the-selection insert.
    function activateTextProcessorCommand(cmd: TextProcessorCommand) {
        const config = LINK_COMMANDS[cmd.insertBefore];
        if (!config) {
            insertTextProcessorText(cmd.insertBefore, cmd.insertAfter);
            return;
        }
        const textarea = getTextarea();
        const start = textarea?.selectionStart ?? 0;
        const end = textarea?.selectionEnd ?? 0;
        // Gamebook has no "dialoguepage" type - every object under _objects is a page there,
        // so GetPageNames() (which filters by that type) would come back empty; use the plain
        // object list in that mode, and the type-filtered one for Text Adventure's real pages.
        const options: ControlOption[] =
            config.kind === "exits" ? (getExitNames() ?? []).map(name => ({ value: name, label: name })) :
                config.kind === "images" ? [] :
                    config.kind === "pages" ? ((($isGamebook ? getObjectNames() : getPageNames()) ?? []).map(name => ({ value: name, label: name }))) :
                    (getObjectNames() ?? []).map(name => ({ value: name, label: name }));
        activeLinkCommand = {
            title: cmd.command,
            config,
            options,
            initialText: textarea?.value.substring(start, end) ?? "",
            range: { start, end },
        };
        linkPickerOpen = true;
    }

    function confirmLinkCommand(target: string, text: string) {
        if (!activeLinkCommand) return;
        const { config, range } = activeLinkCommand;
        insertComposedText(range, config.format(target, text));
        linkPickerOpen = false;
    }

    // Commands not covered by PINNED_ICONS go into the "Insert" dropdown, grouped by
    // INSERT_MENU_GROUPS; anything not in that map (e.g. a future CoreEditor.aslx addition)
    // still shows up, ungrouped, under "More" rather than silently disappearing.
    function buildInsertMenuItems(): DropdownMenuItem[] {
        const byGroup: Record<string, TextProcessorCommand[]> = {};
        for (const cmd of commands) {
            if (PINNED_ICONS[cmd.insertBefore]) continue;
            const group = INSERT_MENU_GROUPS[cmd.insertBefore]?.group ?? "More";
            (byGroup[group] ??= []).push(cmd);
        }
        const items: DropdownMenuItem[] = [];
        let seenGroup = false;
        for (const group of INSERT_MENU_GROUP_ORDER) {
            const cmds = byGroup[group];
            if (!cmds) continue;
            cmds.forEach((cmd, i) => {
                items.push({
                    label: cmd.command,
                    icon: INSERT_MENU_GROUPS[cmd.insertBefore]?.icon,
                    heading: i === 0 ? group : undefined,
                    divider: i === 0 && seenGroup,
                    action: () => activateTextProcessorCommand(cmd),
                });
            });
            seenGroup = true;
        }
        return items;
    }
</script>

<div class="flex items-center gap-1 shrink-0">
    {#each commands as cmd (cmd.command)}
        {const Icon = $derived(PINNED_ICONS[cmd.insertBefore]);}
        {#if Icon}
            <button
                type="button"
                class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5"
                title="{cmd.command} {cmd.info}"
                aria-label={cmd.command}
                onclick={() => activateTextProcessorCommand(cmd)}
            ><Icon size={14} aria-hidden="true" /></button>
        {/if}
    {/each}
    <span class="w-px h-5 bg-surface-200-800 mx-0.5"></span>
    <DropdownMenu items={buildInsertMenuItems()} align="left">
        {#snippet trigger(toggle, open)}
            <button
                type="button"
                class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5 gap-1"
                onclick={toggle}
                aria-haspopup="menu"
                aria-expanded={open}
            ><ListPlus size={14} aria-hidden="true" />{t("common.insert")}<ChevronDown size={12} aria-hidden="true" /></button>
        {/snippet}
    </DropdownMenu>
    <a
        href={docsUrlForPath("/howto/text/text-processor/")}
        target="_blank"
        class="btn btn-xs text-xs px-2 py-0.5 text-surface-600-400 ml-auto"
        title={t("propertyEditor.textProcessorHelp")}
        aria-label={t("propertyEditor.textProcessorHelp")}
    ><CircleQuestionMark size={14} aria-hidden="true" /></a>
</div>

{#if linkPickerOpen && activeLinkCommand}
    <LinkPickerModal
        title={activeLinkCommand.title}
        targetLabel={activeLinkCommand.config.targetLabel}
        targetOptions={activeLinkCommand.options}
        assetSource={activeLinkCommand.config.kind === "images" ? "*.jpg;*.jpeg;*.png;*.gif" : null}
        textMode={activeLinkCommand.config.textMode}
        textLabel={activeLinkCommand.config.textLabel}
        initialText={activeLinkCommand.initialText}
        onconfirm={confirmLinkCommand}
        oncancel={() => { linkPickerOpen = false; }}
    />
{/if}
