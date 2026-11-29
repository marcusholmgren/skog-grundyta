import type { ThinningStatus } from './thinning.ts';

/** Tailwind classes per thinning status, shared by the result sheet and saved-plots list. */
export const THINNING_STATUS_STYLES: Record<
	ThinningStatus,
	{ box: string; dot: string; title: string; needle: string }
> = {
	no_thinning: {
		box: 'bg-emerald-500/15 border-emerald-400/40',
		dot: 'bg-emerald-400 shadow-glow-emerald',
		title: 'text-emerald-400',
		needle: 'bg-emerald-400'
	},
	approaching: {
		box: 'bg-amber-400/15 border-amber-400/40',
		dot: 'bg-amber-400',
		title: 'text-amber-300',
		needle: 'bg-amber-400'
	},
	thinning_needed: {
		box: 'bg-orange-500/20 border-orange-500/50',
		dot: 'bg-orange-500 shadow-glow-amber',
		title: 'text-orange-400',
		needle: 'bg-orange-500 shadow-glow-amber'
	},
	too_young: {
		box: 'bg-sky-500/15 border-sky-400/40',
		dot: 'bg-sky-400',
		title: 'text-sky-300',
		needle: 'bg-sky-400'
	},
	mature_review: {
		box: 'bg-sky-500/15 border-sky-400/40',
		dot: 'bg-sky-400',
		title: 'text-sky-300',
		needle: 'bg-sky-400'
	}
};
