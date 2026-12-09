/** Section colour by position: --h0 … --h7, then round again. */
export const hue = (sectionIndex: number) => `var(--h${sectionIndex % 8})`
