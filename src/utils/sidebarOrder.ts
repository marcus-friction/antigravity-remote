import {
  InboxFilterTab,
  InboxProjectGroup,
  InboxThreadItem,
} from '../types/inbox';

/**
 * Delay after selecting a thread in the sidebar before demoted/re-ranked cards
 * settle into their new sorted positions, avoiding immediate jumpiness right
 * when an `unread`/`error` state clears on selection.
 */
export const THREAD_SELECT_REORDER_DELAY_MS = 3_000;

/**
 * Delay after the drawer transitions to closed (`visible: false`) before
 * releasing an active reorder hold off-screen. Exceeds the 180ms slide-out
 * animation and 260ms park safety timer so cards never jump while closing.
 */
export const DRAWER_CLOSE_SETTLE_DELAY_MS = 300;

/**
 * Brief grace delay after a user finishes dragging the sidebar list when the
 * main reorder hold timer expired mid-scroll.
 */
export const SCROLL_END_SETTLE_DELAY_MS = 350;

/**
 * Safety cap after momentum scroll begins in case a platform/driver omits
 * `onMomentumScrollEnd`, ensuring deferred reorders always settle.
 */
export const MOMENTUM_SCROLL_SETTLE_FALLBACK_MS = 1_500;

export interface InboxOrderHold {
  tab: InboxFilterTab;
  threadIds: readonly string[];
  selectedThreadIds: ReadonlySet<string>;
}

export interface ProjectsOrderHold {
  groupIds: readonly string[];
  threadIdsByGroupId: Readonly<Record<string, readonly string[]>>;
}

/**
 * Returns true when selecting `thread` in the Inbox list could immediately
 * shift card order (clearing `unread`/`error` -> `idle`, or extending an
 * active hold on the current tab while the user clicks through threads).
 */
export function shouldHoldInboxOrderOnSelect(
  thread: Pick<InboxThreadItem, 'attentionKind'>,
  activeHold: InboxOrderHold | null,
  selectedTab: InboxFilterTab,
): boolean {
  if (activeHold && activeHold.tab === selectedTab) {
    return true;
  }
  return thread.attentionKind === 'unread' || thread.attentionKind === 'error';
}

/**
 * Captures the currently displayed Inbox thread order for a brief reorder hold.
 */
export function createInboxOrderHold(
  selectedTab: InboxFilterTab,
  displayedThreads: readonly InboxThreadItem[],
  selectedThreadId: string,
  existingHold: InboxOrderHold | null,
): InboxOrderHold {
  const nextSelectedIds = new Set<string>(
    existingHold && existingHold.tab === selectedTab
      ? existingHold.selectedThreadIds
      : [],
  );
  nextSelectedIds.add(selectedThreadId);
  return {
    tab: selectedTab,
    threadIds: displayedThreads.map((t) => t.id),
    selectedThreadIds: nextSelectedIds,
  };
}

/**
 * Preserves the held Inbox card order (and keeps recently-selected threads
 * visible on filtered tabs such as `Attention`) while live thread state,
 * badges, and metadata continue updating in place from the latest snapshot.
 */
export function applyInboxOrderHold(params: {
  hold: InboxOrderHold | null;
  selectedTab: InboxFilterTab;
  allSnapshotThreads: readonly InboxThreadItem[];
  filteredThreads: readonly InboxThreadItem[];
}): InboxThreadItem[] {
  const { hold, selectedTab, allSnapshotThreads, filteredThreads } = params;
  if (!hold || hold.tab !== selectedTab || hold.threadIds.length === 0) {
    return filteredThreads as InboxThreadItem[];
  }

  const allById = new Map<string, InboxThreadItem>();
  for (const thread of allSnapshotThreads) {
    allById.set(thread.id, thread);
  }

  const heldThreads: InboxThreadItem[] = [];
  const seenIds = new Set<string>();
  for (const id of hold.threadIds) {
    if (seenIds.has(id)) {
      continue;
    }
    const latest = allById.get(id);
    if (!latest) {
      continue;
    }
    seenIds.add(id);
    heldThreads.push(latest);
  }

  const newPriorityThreads: InboxThreadItem[] = [];
  const newOtherThreads: InboxThreadItem[] = [];
  for (const thread of filteredThreads) {
    if (seenIds.has(thread.id)) {
      continue;
    }
    seenIds.add(thread.id);
    if (
      thread.needsAttention ||
      thread.attentionKind === 'running' ||
      thread.isActiveThread
    ) {
      newPriorityThreads.push(thread);
    } else {
      newOtherThreads.push(thread);
    }
  }

  if (newPriorityThreads.length === 0 && newOtherThreads.length === 0) {
    return heldThreads;
  }

  if (newPriorityThreads.length === 0) {
    return [...heldThreads, ...newOtherThreads];
  }

  // Place genuinely new priority threads right after the contiguous top
  // active/attention/held prefix so they appear promptly without shifting any
  // cards above them or getting buried beneath older idle items.
  let insertIndex = 0;
  while (insertIndex < heldThreads.length) {
    const t = heldThreads[insertIndex];
    if (
      t.needsAttention ||
      t.attentionKind === 'running' ||
      t.isActiveThread ||
      hold.selectedThreadIds.has(t.id)
    ) {
      insertIndex++;
    } else {
      break;
    }
  }

  return [
    ...heldThreads.slice(0, insertIndex),
    ...newPriorityThreads,
    ...heldThreads.slice(insertIndex),
    ...newOtherThreads,
  ];
}

/**
 * Returns true when selecting `thread` in the Projects view could immediately
 * reorder project groups or threads within a project.
 */
export function shouldHoldProjectsOrderOnSelect(
  thread: Pick<InboxThreadItem, 'attentionKind'>,
  isCurrentThread: boolean,
  activeHold: ProjectsOrderHold | null,
): boolean {
  if (activeHold) {
    return true;
  }
  return (
    !isCurrentThread ||
    thread.attentionKind === 'unread' ||
    thread.attentionKind === 'error'
  );
}

/**
 * Captures the currently displayed project group order and per-project thread
 * order for a brief reorder hold.
 */
export function createProjectsOrderHold(
  displayedGroups: readonly InboxProjectGroup[],
): ProjectsOrderHold {
  const groupIds: string[] = [];
  const threadIdsByGroupId: Record<string, readonly string[]> = {};
  for (const group of displayedGroups) {
    groupIds.push(group.id);
    threadIdsByGroupId[group.id] = group.threads.map((t) => t.id);
  }
  return {
    groupIds,
    threadIdsByGroupId,
  };
}

/**
 * Preserves the held Projects group and nested thread order while live project
 * badges, active highlights, and thread statuses continue updating in place.
 */
export function applyProjectsOrderHold(params: {
  hold: ProjectsOrderHold | null;
  groups: readonly InboxProjectGroup[];
}): InboxProjectGroup[] {
  const { hold, groups } = params;
  if (!hold || hold.groupIds.length === 0) {
    return groups as InboxProjectGroup[];
  }

  const groupById = new Map<string, InboxProjectGroup>();
  for (const group of groups) {
    groupById.set(group.id, group);
  }

  const stabilizeGroup = (group: InboxProjectGroup): InboxProjectGroup => {
    const pinnedThreadIds = hold.threadIdsByGroupId[group.id];
    if (
      !pinnedThreadIds ||
      pinnedThreadIds.length === 0 ||
      group.threads.length <= 1
    ) {
      return group;
    }
    const threadById = new Map<string, InboxThreadItem>();
    for (const thread of group.threads) {
      threadById.set(thread.id, thread);
    }
    const orderedThreads: InboxThreadItem[] = [];
    const seenThreadIds = new Set<string>();
    for (const id of pinnedThreadIds) {
      if (seenThreadIds.has(id)) {
        continue;
      }
      const latest = threadById.get(id);
      if (latest) {
        seenThreadIds.add(id);
        orderedThreads.push(latest);
      }
    }
    for (const thread of group.threads) {
      if (!seenThreadIds.has(thread.id)) {
        seenThreadIds.add(thread.id);
        orderedThreads.push(thread);
      }
    }
    const unchanged =
      orderedThreads.length === group.threads.length &&
      orderedThreads.every((t, idx) => t === group.threads[idx]);
    return unchanged ? group : { ...group, threads: orderedThreads };
  };

  const result: InboxProjectGroup[] = [];
  const seenGroupIds = new Set<string>();
  for (const groupId of hold.groupIds) {
    if (seenGroupIds.has(groupId)) {
      continue;
    }
    const latestGroup = groupById.get(groupId);
    if (latestGroup) {
      seenGroupIds.add(groupId);
      result.push(stabilizeGroup(latestGroup));
    }
  }
  for (const group of groups) {
    if (!seenGroupIds.has(group.id)) {
      seenGroupIds.add(group.id);
      result.push(group);
    }
  }
  return result;
}
