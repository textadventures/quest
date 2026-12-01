<script lang="ts">
    import { isGamebook, isLoaded } from "#lib/editor-store.js";
    import { isNoticeDismissed, dismissNotice } from "#lib/dismissed-notices.js";
    import { SQUIFFY_CONVERTING_FROM_QUEST_URL } from "#lib/squiffy-links.js";
    import { t } from "#lib/i18n/index.js";

    // Shown once, the first time a gamebook is opened, until dismissed: gamebook mode keeps
    // working but gets no new features, and Squiffy can convert a gamebook (#2918).
    const NOTICE_ID = "gamebook-squiffy";

    let dismissed = $state<boolean | null>(null);

    $effect(() => {
        if (!$isLoaded || !$isGamebook || dismissed !== null) return;
        void isNoticeDismissed(NOTICE_ID).then(d => dismissed = d);
    });

    function handleDismiss() {
        dismissed = true;
        void dismissNotice(NOTICE_ID);
    }
</script>

{#if $isLoaded && $isGamebook && dismissed === false}
    <div class="flex flex-wrap items-center gap-3 px-4 py-2 bg-primary-100-900 border-b border-primary-300-700 text-sm" data-testid="gamebook-squiffy-banner">
        <span class="flex-1">{t("gamebookSquiffyBanner.message")}</span>
        <a class="anchor" href={SQUIFFY_CONVERTING_FROM_QUEST_URL} target="_blank" rel="noopener noreferrer">{t("gamebookSquiffyBanner.learnHow")}</a>
        <button type="button" class="btn btn-xs preset-tonal" onclick={handleDismiss}>{t("common.dismiss")}</button>
    </div>
{/if}
