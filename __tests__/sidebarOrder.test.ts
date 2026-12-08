import { InboxProjectGroup, InboxThreadItem } from '../src/types/inbox';
import {
  applyInboxOrderHold,
  applyProjectsOrderHold,
  createInboxOrderHold,
  createProjectsOrderHold,
  shouldHoldInboxOrderOnSelect,
  shouldHoldProjectsOrderOnSelect,
} from '../src/utils/sidebarOrder';

function makeThread(
  overrides: Partial<InboxThreadItem> & { id: string },
): InboxThreadItem {
  const cascadeId = overrides.cascadeId ?? overrides.id.split(':')[1] ?? overrides.id;
  const instanceUuid = overrides.instanceUuid ?? 'ws-1';
  const attentionKind = overrides.attentionKind ?? 'idle';
  return {
    cascadeId,
    trajectoryId: cascadeId,
    title: `Thread ${cascadeId}`,
    projectId: null,
    projectName: 'demo-project',
    workspaceName: 'demo-project',
    instanceUuid,
    instanceName: 'Primary Box',
    source: 'remote-control',
    targetUrl: `https://antigravity.google.com/r/${instanceUuid}?p=c%2F${cascadeId}`,
    childPath: `c/${cascadeId}`,
    attentionKind,
    needsAttention:
      overrides.needsAttention ??
      (attentionKind === 'approval' ||
        attentionKind === 'error' ||
        attentionKind === 'unread'),
    attentionReason:
      overrides.attentionReason ??
      (attentionKind === 'unread'
        ? 'Agent finished — unread updates'
        : attentionKind === 'error'
          ? 'Stopped due to an execution error'
          : attentionKind === 'running'
            ? 'Agent is working…'
            : 'Idle'),
    stepCount: 5,
    waitingStepCount: attentionKind === 'approval' ? 1 : 0,
    lastModifiedAtMs: 1_700_000_000_000,
    lastUserViewAtMs: 0,
    isActiveThread: false,
    isPinned: false,
    hasRunningSubagents: false,
    ...overrides,
  };
}

function makeProjectGroup(
  overrides: Partial<InboxProjectGroup> & {
    id: string;
    name: string;
    threads: InboxThreadItem[];
  },
): InboxProjectGroup {
  return {
    projectId: overrides.id,
    workspaceName: overrides.name,
    workspaceUri: `file:///work/${overrides.name}`,
    instanceUuid: 'ws-1',
    instanceName: 'Primary Box',
    source: 'remote-control',
    latestModifiedAtMs: 1_700_000_000_000,
    attentionCount: overrides.threads.filter((t) => t.needsAttention).length,
    urgentCount: overrides.threads.filter(
      (t) => t.attentionKind === 'approval' || t.attentionKind === 'error',
    ).length,
    runningCount: overrides.threads.filter((t) => t.attentionKind === 'running')
      .length,
    hasActiveThread: overrides.threads.some((t) => t.isActiveThread),
    newChatUrl: 'https://antigravity.google.com/r/ws-1',
    ...overrides,
  };
}

describe('sidebarOrder helpers', () => {
  it('determines when Inbox selection should start or extend an order hold', () => {
    expect(
      shouldHoldInboxOrderOnSelect({ attentionKind: 'unread' }, null, 'all'),
    ).toBe(true);
    expect(
      shouldHoldInboxOrderOnSelect({ attentionKind: 'error' }, null, 'all'),
    ).toBe(true);
    expect(
      shouldHoldInboxOrderOnSelect({ attentionKind: 'idle' }, null, 'all'),
    ).toBe(false);
    expect(
      shouldHoldInboxOrderOnSelect({ attentionKind: 'running' }, null, 'all'),
    ).toBe(false);
    expect(
      shouldHoldInboxOrderOnSelect({ attentionKind: 'approval' }, null, 'all'),
    ).toBe(false);

    const existingHold = createInboxOrderHold(
      'all',
      [makeThread({ id: 'ws-1:a', attentionKind: 'unread' })],
      'ws-1:a',
      null,
    );
    expect(
      shouldHoldInboxOrderOnSelect(
        { attentionKind: 'idle' },
        existingHold,
        'all',
      ),
    ).toBe(true);
    expect(
      shouldHoldInboxOrderOnSelect(
        { attentionKind: 'idle' },
        existingHold,
        'attention',
      ),
    ).toBe(false);
  });

  it('keeps demoted unread and error threads in place on Inbox All tab while updating state in place', () => {
    const before = [
      makeThread({ id: 'ws-1:err', attentionKind: 'error', lastModifiedAtMs: 100 }),
      makeThread({ id: 'ws-1:u1', attentionKind: 'unread', lastModifiedAtMs: 200 }),
      makeThread({ id: 'ws-1:u2', attentionKind: 'unread', lastModifiedAtMs: 150 }),
      makeThread({ id: 'ws-1:run', attentionKind: 'running', lastModifiedAtMs: 500 }),
      makeThread({ id: 'ws-1:idle', attentionKind: 'idle', lastModifiedAtMs: 400 }),
    ];

    const hold1 = createInboxOrderHold('all', before, 'ws-1:u1', null);

    // After selecting u1, snapshot re-sorts u1 down into the idle section below idle (400 > 200)
    const afterSelectU1 = [
      before[0],
      before[2],
      before[3],
      before[4],
      makeThread({
        id: 'ws-1:u1',
        attentionKind: 'idle',
        needsAttention: false,
        isActiveThread: true,
        lastModifiedAtMs: 200,
      }),
    ];

    const held1 = applyInboxOrderHold({
      hold: hold1,
      selectedTab: 'all',
      allSnapshotThreads: afterSelectU1,
      filteredThreads: afterSelectU1,
    });
    expect(held1.map((t) => t.id)).toEqual([
      'ws-1:err',
      'ws-1:u1',
      'ws-1:u2',
      'ws-1:run',
      'ws-1:idle',
    ]);
    expect(held1[1].attentionKind).toBe('idle');
    expect(held1[1].isActiveThread).toBe(true);

    // Selecting err while hold1 is active keeps both err and u1 anchored
    const hold2 = createInboxOrderHold('all', held1, 'ws-1:err', hold1);
    const afterSelectErr = [
      before[2],
      before[3],
      before[4],
      makeThread({
        id: 'ws-1:u1',
        attentionKind: 'idle',
        needsAttention: false,
        isActiveThread: false,
        lastModifiedAtMs: 200,
      }),
      makeThread({
        id: 'ws-1:err',
        attentionKind: 'idle',
        needsAttention: false,
        isActiveThread: true,
        lastModifiedAtMs: 100,
      }),
    ];

    const held2 = applyInboxOrderHold({
      hold: hold2,
      selectedTab: 'all',
      allSnapshotThreads: afterSelectErr,
      filteredThreads: afterSelectErr,
    });
    expect(held2.map((t) => t.id)).toEqual([
      'ws-1:err',
      'ws-1:u1',
      'ws-1:u2',
      'ws-1:run',
      'ws-1:idle',
    ]);
    expect(held2[0].isActiveThread).toBe(true);
    expect(held2[0].attentionKind).toBe('idle');

    // Releasing the hold immediately returns canonical sorted order
    const released = applyInboxOrderHold({
      hold: null,
      selectedTab: 'all',
      allSnapshotThreads: afterSelectErr,
      filteredThreads: afterSelectErr,
    });
    expect(released).toBe(afterSelectErr);
  });

  it('keeps recently-selected threads visible in-place on the Attention tab until hold clears', () => {
    const u1 = makeThread({ id: 'ws-1:u1', attentionKind: 'unread' });
    const u2 = makeThread({ id: 'ws-1:u2', attentionKind: 'unread' });
    const hold = createInboxOrderHold('attention', [u1, u2], 'ws-1:u1', null);

    const u1Read = makeThread({
      id: 'ws-1:u1',
      attentionKind: 'idle',
      needsAttention: false,
      isActiveThread: true,
    });
    const allAfter = [u2, u1Read];
    const attentionFilteredAfter = [u2];

    const held = applyInboxOrderHold({
      hold,
      selectedTab: 'attention',
      allSnapshotThreads: allAfter,
      filteredThreads: attentionFilteredAfter,
    });
    expect(held.map((t) => t.id)).toEqual(['ws-1:u1', 'ws-1:u2']);
    expect(held[0].attentionKind).toBe('idle');
    expect(held[0].isActiveThread).toBe(true);

    // Works even when the last attention item is selected (filteredThreads becomes empty)
    const hold2 = createInboxOrderHold('attention', held, 'ws-1:u2', hold);
    const u2Read = makeThread({
      id: 'ws-1:u2',
      attentionKind: 'idle',
      needsAttention: false,
      isActiveThread: true,
    });
    const heldAllRead = applyInboxOrderHold({
      hold: hold2,
      selectedTab: 'attention',
      allSnapshotThreads: [
        { ...u1Read, isActiveThread: false },
        u2Read,
      ],
      filteredThreads: [],
    });
    expect(heldAllRead.map((t) => t.id)).toEqual(['ws-1:u1', 'ws-1:u2']);
  });

  it('drops archived threads and places genuinely new priority vs idle threads cleanly after the contiguous top prefix', () => {
    const a = makeThread({ id: 'ws-1:a', attentionKind: 'unread' });
    const b = makeThread({ id: 'ws-1:b', attentionKind: 'running' });
    const c = makeThread({ id: 'ws-1:c', attentionKind: 'idle' });
    const olderSelectedIdle = makeThread({
      id: 'ws-1:old-idle',
      attentionKind: 'idle',
    });
    const archived = makeThread({ id: 'ws-1:arch', attentionKind: 'idle' });
    const hold1 = createInboxOrderHold(
      'all',
      [a, b, c, olderSelectedIdle, archived],
      'ws-1:a',
      null,
    );
    // Extending the hold by tapping an older idle item further down must NOT bury a
    // brand-new approval thread below `c` / `old-idle`.
    const hold2 = createInboxOrderHold(
      'all',
      [a, b, c, olderSelectedIdle, archived],
      'ws-1:old-idle',
      hold1,
    );

    const aRead = makeThread({
      id: 'ws-1:a',
      attentionKind: 'idle',
      needsAttention: false,
      isActiveThread: false,
    });
    const oldIdleActive = makeThread({
      id: 'ws-1:old-idle',
      attentionKind: 'idle',
      needsAttention: false,
      isActiveThread: true,
    });
    const newApproval = makeThread({
      id: 'ws-1:new-approval',
      attentionKind: 'approval',
      needsAttention: true,
    });
    const newIdle = makeThread({
      id: 'ws-1:new-idle',
      attentionKind: 'idle',
      needsAttention: false,
    });
    const nextSnapshot = [newApproval, b, newIdle, c, oldIdleActive, aRead];

    const held = applyInboxOrderHold({
      hold: hold2,
      selectedTab: 'all',
      allSnapshotThreads: nextSnapshot,
      filteredThreads: nextSnapshot,
    });

    // `a` and `b` stay pinned at indices 0..1; `new-approval` appears right after the
    // contiguous priority/held prefix without shifting `a` or `b` or burying beneath `c`;
    // `arch` is dropped; `new-idle` appends.
    expect(held.map((t) => t.id)).toEqual([
      'ws-1:a',
      'ws-1:b',
      'ws-1:new-approval',
      'ws-1:c',
      'ws-1:old-idle',
      'ws-1:new-idle',
    ]);
  });

  it('holds Projects group order and nested thread order while updating badges and active state in place', () => {
    const a1 = makeThread({ id: 'ws-1:a1', isActiveThread: true, attentionKind: 'idle' });
    const a2 = makeThread({ id: 'ws-1:a2', attentionKind: 'idle' });
    const b1 = makeThread({ id: 'ws-1:b1', attentionKind: 'unread' });
    const b2 = makeThread({ id: 'ws-1:b2', attentionKind: 'idle' });

    const projA = makeProjectGroup({ id: 'p-a', name: 'alpha', threads: [a1, a2] });
    const projB = makeProjectGroup({ id: 'p-b', name: 'beta', threads: [b1, b2] });

    expect(shouldHoldProjectsOrderOnSelect(a1, true, null)).toBe(false);
    expect(shouldHoldProjectsOrderOnSelect(b1, false, null)).toBe(true);
    expect(shouldHoldProjectsOrderOnSelect(a2, false, null)).toBe(true);

    const hold = createProjectsOrderHold([projA, projB]);
    expect(shouldHoldProjectsOrderOnSelect(a1, true, hold)).toBe(true);

    // After tapping b2 in Project B, canonical buildProjectGroups puts Project B first
    // and puts b2 above b1 inside Project B.
    const a1Inactive = { ...a1, isActiveThread: false };
    const b2Active = { ...b2, isActiveThread: true };
    const nextProjB = makeProjectGroup({
      id: 'p-b',
      name: 'beta',
      threads: [b2Active, b1],
    });
    const nextProjA = makeProjectGroup({
      id: 'p-a',
      name: 'alpha',
      threads: [a2, a1Inactive],
    });
    const newProjC = makeProjectGroup({
      id: 'p-c',
      name: 'gamma',
      threads: [],
    });

    const heldGroups = applyProjectsOrderHold({
      hold,
      groups: [nextProjB, nextProjA, newProjC],
    });

    expect(heldGroups.map((g) => g.id)).toEqual(['p-a', 'p-b', 'p-c']);
    expect(heldGroups[0].hasActiveThread).toBe(false);
    expect(heldGroups[0].threads.map((t) => t.id)).toEqual(['ws-1:a1', 'ws-1:a2']);
    expect(heldGroups[1].hasActiveThread).toBe(true);
    expect(heldGroups[1].threads.map((t) => t.id)).toEqual(['ws-1:b1', 'ws-1:b2']);
    expect(heldGroups[1].threads[1].isActiveThread).toBe(true);
  });
});
