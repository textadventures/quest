// Runs axe-core on a page once its animations and transitions have finished, and returns the
// violations as plain objects ({ id, impact, help, nodes: [{ target, failureSummary, message }] }),
// where message is the first of axe's messages on why the node fails.
//
// axe measures colours as they are when it runs, so an element part-way through a fade-in (the
// player's More below button, #3446) has its text part-transparent and fails color-contrast.
// So this first waits until no finite animation is running, checking again after each wait, as
// one can start while it waits (the button fades in 150ms into a 250ms output fade). Something can
// also start animating in what axe audits while it runs (the output overflowing once the map has
// drawn, say), so if an animation or transition starts there during the run, it waits again and
// runs axe again.
//
// The page must already have axe loaded (page.addScriptTag({ path: axePath })).
// `context` is what axe audits: a CSS selector, an axe context object, or null for the whole page.

export const WCAG_AA = { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } };

export function runAxe(page, context = null, options = WCAG_AA) {
    return page.evaluate(async ({ context, options }) => {
        // Paused, idle and endless animations never finish, so they aren't waited for
        const running = () => document.getAnimations()
            .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
        const describe = (a) => {
            const el = a.effect?.target;
            const name = a.animationName ?? a.transitionProperty ?? 'animation';
            return `${name} on ${el ? `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList?.length ? `.${[...el.classList].join('.')}` : ''}` : '?'}`;
        };
        async function settle() {
            const deadline = performance.now() + 10000;
            for (let now = running(); now.length; now = running()) {
                const left = deadline - performance.now();
                if (left <= 0) throw new Error(`axe: animations still running after 10s: ${now.map(describe).join(', ')}`);
                await Promise.race([
                    Promise.allSettled(now.map((a) => a.finished)),
                    new Promise((resolve) => setTimeout(resolve, left)),
                ]);
            }
        }
        // Only what axe audits matters: with a selector, an animation elsewhere is ignored
        const audited = (target) => typeof context !== 'string'
            || [...document.querySelectorAll(context)].some((root) => root.contains(target));
        const events = ['animationstart', 'transitionstart'];
        for (let attempt = 0; attempt < 5; attempt++) {
            await settle();
            // settle() returned straight after finding nothing running, so nothing can start
            // between that check and these listeners
            let moved = false;
            const mark = (e) => { if (audited(e.target)) moved = true; };
            for (const e of events) document.addEventListener(e, mark, true);
            let result;
            try {
                result = await window.axe.run(context ?? document, options);
            } finally {
                for (const e of events) document.removeEventListener(e, mark, true);
            }
            if (!moved) {
                return result.violations.map((v) => ({
                    id: v.id,
                    impact: v.impact,
                    help: v.help,
                    nodes: v.nodes.map((n) => ({ target: n.target, failureSummary: n.failureSummary ?? '', message: n.any[0]?.message ?? '' })),
                }));
            }
        }
        throw new Error('axe: animations kept starting while it ran, 5 times in a row');
    }, { context, options });
}
