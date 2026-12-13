/** Smallest scale at which the "Checked Out" pill is still legible; below it the pill is hidden. */
export const MIN_READABLE_PILL_SCALE = 0.52;

export interface CheckedOutPillLayoutInput {
  /** Width of the branch row's content box. */
  rowAvailableWidth: number;
  /** Indent, icon and the gaps before the branch label. */
  prefixWidth: number;
  /** Width the branch label needs to show its full text. */
  branchLabelNaturalWidth: number;
  /** Width of all fixed trailing content and flex gaps (0 when absent). */
  trackingWidth: number;
  /** Natural width of the pill at scale 1. */
  pillBaseWidth: number;
  minReadableScale?: number;
}

export interface CheckedOutPillLayout {
  visible: boolean;
  /** 0 when hidden, otherwise within `[minReadableScale, 1]`. */
  scale: number;
}

/**
 * Space is reserved for the branch name first; the pill only gets what is left over. It shrinks
 * proportionally down to the readability threshold and is hidden below that, so it never crowds the name.
 */
export function computeCheckedOutPillLayout(input: CheckedOutPillLayoutInput): CheckedOutPillLayout {
  const { rowAvailableWidth, prefixWidth, branchLabelNaturalWidth, trackingWidth, pillBaseWidth } = input;
  const minReadableScale = Number.isFinite(input.minReadableScale)
    ? Math.min(1, Math.max(0, input.minReadableScale as number))
    : MIN_READABLE_PILL_SCALE;
  if (!Number.isFinite(rowAvailableWidth) || !(rowAvailableWidth > 0)
    || !Number.isFinite(pillBaseWidth) || !(pillBaseWidth > 0)) {
    return { visible: false, scale: 0 };
  }
  const safePrefixWidth = Number.isFinite(prefixWidth) ? Math.max(0, prefixWidth) : 0;
  const safeBranchLabelNaturalWidth = Number.isFinite(branchLabelNaturalWidth) ? Math.max(0, branchLabelNaturalWidth) : 0;
  const safeTrackingWidth = Number.isFinite(trackingWidth) ? Math.max(0, trackingWidth) : 0;
  const remainingForPill = rowAvailableWidth - safePrefixWidth - safeBranchLabelNaturalWidth - safeTrackingWidth;
  if (remainingForPill >= pillBaseWidth) {
    return { visible: true, scale: 1 };
  }
  const readablePillWidth = pillBaseWidth * minReadableScale;
  const comparisonTolerance = Number.EPSILON * 16 * Math.max(1, pillBaseWidth, Math.abs(remainingForPill));
  if (remainingForPill + comparisonTolerance < readablePillWidth) {
    return { visible: false, scale: 0 };
  }
  return {
    visible: true,
    scale: Math.min(1, Math.max(minReadableScale, remainingForPill / pillBaseWidth)),
  };
}

export interface WorktreePillLayoutInput {
  rowAvailableWidth: number;
  prefixWidth: number;
  branchLabelNaturalWidth: number;
  trackingWidth: number;
  fullPillBaseWidth: number;
  compactPillBaseWidth: number;
  minReadableScale?: number;
}

export interface WorktreePillLayout {
  text: 'WORKTREE' | 'WT';
  scale: number;
}

export function computeWorktreePillLayout(input: WorktreePillLayoutInput): WorktreePillLayout {
  const minReadableScale = Number.isFinite(input.minReadableScale)
    ? Math.min(1, Math.max(0, input.minReadableScale as number))
    : MIN_READABLE_PILL_SCALE;
  const widths = [
    input.rowAvailableWidth,
    input.prefixWidth,
    input.branchLabelNaturalWidth,
    input.trackingWidth,
    input.fullPillBaseWidth,
    input.compactPillBaseWidth,
  ];
  if (widths.some((width) => !Number.isFinite(width))
    || !(input.rowAvailableWidth > 0)
    || input.prefixWidth < 0
    || input.branchLabelNaturalWidth < 0
    || input.trackingWidth < 0
    || !(input.fullPillBaseWidth > 0)
    || !(input.compactPillBaseWidth > 0)) {
    return { text: 'WT', scale: minReadableScale };
  }

  const fullLayout = computeCheckedOutPillLayout({
    rowAvailableWidth: input.rowAvailableWidth,
    prefixWidth: input.prefixWidth,
    branchLabelNaturalWidth: input.branchLabelNaturalWidth,
    trackingWidth: input.trackingWidth,
    pillBaseWidth: input.fullPillBaseWidth,
    minReadableScale,
  });
  if (fullLayout.visible) {
    return { text: 'WORKTREE', scale: fullLayout.scale };
  }

  const compactLayout = computeCheckedOutPillLayout({
    rowAvailableWidth: input.rowAvailableWidth,
    prefixWidth: input.prefixWidth,
    branchLabelNaturalWidth: input.branchLabelNaturalWidth,
    trackingWidth: input.trackingWidth,
    pillBaseWidth: input.compactPillBaseWidth,
    minReadableScale,
  });
  if (compactLayout.visible) {
    return { text: 'WT', scale: compactLayout.scale };
  }

  return { text: 'WT', scale: minReadableScale };
}
