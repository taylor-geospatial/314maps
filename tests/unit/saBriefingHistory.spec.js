import { describe, expect, it, vi } from 'vitest';
import SaHome from '../../src/components/SaHome.vue';
import { locationIdentity, locationNavMode } from '../../src/utils/saShareUrl';

// Regression cover for the "Back exits the site" blocker: a briefing used to be
// written into the URL with router.replace() at every step, so the only history
// entry a visitor ever had was the page they arrived from. Opening a briefing
// must PUSH; tweaking an open one (lens switch) must REPLACE, so Back is one
// press and not one-per-tweak.

const ARCH = { lat: 38.6247, lon: -90.1847, label: 'Gateway Arch' };
const SOULARD = { lat: 38.6031, lon: -90.1994, label: 'Soulard Market' };

function fakeHome(currentQuery = {}) {
  const push = vi.fn(() => Promise.resolve());
  const replace = vi.fn(() => Promise.resolve());
  const ctx = {
    query: '',
    selectedCategory: null,
    $router: {
      push,
      replace,
      currentRoute: { value: { path: '/', query: currentQuery } }
    },
    $route: { path: '/', query: currentQuery },
    $nextTick: () => Promise.resolve()
  };
  return { ctx, push, replace };
}

function syncRouteLocation(ctx, place, lens) {
  return SaHome.methods.syncRouteLocation.call(ctx, place, lens);
}

describe('briefing history model', () => {
  it('ignores lens when identifying the place a URL points at', () => {
    expect(locationIdentity({ at: '38.6247,-90.1847', place: 'Gateway Arch' }))
      .toBe(locationIdentity({ at: '38.6247,-90.1847', place: 'Gateway Arch', lens: 'flood' }));
    expect(locationIdentity({})).toBe('');
    expect(locationIdentity({ place: 'Soulard' })).toBe('place:soulard');
    expect(locationIdentity({ label: 'Soulard' })).toBe('place:soulard');
    expect(locationIdentity(new URLSearchParams('?at=38.6247,-90.1847'))).toBe('at:38.6247,-90.1847');
  });

  it('pushes on open, replaces on tweak, pushes on a new place, replaces on clear', () => {
    const arch = { at: '38.6247,-90.1847', place: 'Gateway Arch' };
    expect(locationNavMode({}, arch)).toBe('push');
    expect(locationNavMode({ '.query': 'crime' }, arch)).toBe('push');
    expect(locationNavMode(arch, { ...arch, lens: 'flood' })).toBe('replace');
    expect(locationNavMode({ ...arch, lens: 'flood' }, { ...arch, lens: 'activity' })).toBe('replace');
    expect(locationNavMode(arch, { at: '38.6031,-90.1994', place: 'Soulard Market' })).toBe('push');
    expect(locationNavMode(arch, {})).toBe('replace');
    expect(locationNavMode({}, {})).toBe('replace');
  });

  it('pushes a history entry when a briefing opens from the home page', async () => {
    const { ctx, push, replace } = fakeHome({});
    await syncRouteLocation(ctx, ARCH, 'overview');
    expect(replace).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0][0]).toEqual({
      path: '/',
      query: { at: '38.6247,-90.1847', place: 'Gateway Arch' }
    });
  });

  it('replaces, not pushes, when only the lens changes inside an open briefing', async () => {
    const open = { at: '38.6247,-90.1847', place: 'Gateway Arch' };
    const { ctx, push, replace } = fakeHome(open);
    await syncRouteLocation(ctx, ARCH, 'flood');
    expect(push).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace.mock.calls[0][0].query).toEqual({ ...open, lens: 'flood' });
  });

  it('pushes when the visitor moves to a different place', async () => {
    const { ctx, push, replace } = fakeHome({ at: '38.6247,-90.1847', place: 'Gateway Arch' });
    await syncRouteLocation(ctx, SOULARD, 'overview');
    expect(replace).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('replaces when the briefing is cleared so Back still leaves the site home', async () => {
    const { ctx, push, replace } = fakeHome({ at: '38.6247,-90.1847', place: 'Gateway Arch' });
    await syncRouteLocation(ctx, null);
    expect(push).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace.mock.calls[0][0].query).toEqual({});
  });

  it('writes nothing at all when the URL already says what it would say', async () => {
    const open = { at: '38.6247,-90.1847', place: 'Gateway Arch' };
    const { ctx, push, replace } = fakeHome(open);
    await syncRouteLocation(ctx, ARCH, 'overview');
    expect(push).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });
});
