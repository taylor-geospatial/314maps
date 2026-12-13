import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The gazetteer is live Parquet over HTTP Range requests, so the geocoder is
// mocked here: these cases are about what the search box DOES with each class of
// hit, not about matching (tests/unit/saGazetteer.spec.js covers that).
const geocodeAddress = vi.fn();
const suggestAddresses = vi.fn();

vi.mock('../../src/utils/saGeocoder', () => ({
  geocodeAddress: (...args) => geocodeAddress(...args),
  suggestAddresses: (...args) => suggestAddresses(...args),
  hasCachedAddressLookup: () => true,
  loadLocalPlaces: () => Promise.resolve([]),
  looksLikeAddressQuery: () => true,
  searchLocalPlaces: () => [],
  warmGazetteer: () => Promise.resolve(null),
  placeKindLabel: kind => kind,
  // The real classification, imported by the component from the geocoder.
  isSuggestionHit: hit => new Set(['suggestion', 'directional']).has(hit?.match)
}));

const SaSearchBox = (await import('../../src/components/SaSearchBox.vue')).default;

const exactHit = {
  kind: 'address',
  kindLabel: 'Address',
  label: '4100 Delmar Blvd, St. Louis, MO 63108',
  subtitle: '',
  lon: -90.24287,
  lat: 38.64523,
  match: 'exact',
  confidence: 1
};

const interpolatedHit = {
  kind: 'address',
  kindLabel: 'Address',
  label: '1520 Market St, St. Louis, MO 63103',
  subtitle: 'within the 1500-1598 block',
  lon: -90.20334,
  lat: 38.628,
  match: 'interpolated',
  confidence: 0.72,
  approximate: true
};

const suffixSuggestion = {
  kind: 'street',
  kindLabel: 'Street',
  label: 'Page Blvd',
  subtitle: 'St. Louis',
  lon: -90.2576,
  lat: 38.65775,
  match: 'suggestion',
  confidence: 0.4
};

const directionalNorth = {
  kind: 'street',
  kindLabel: 'Street',
  label: 'N Skinker Blvd',
  subtitle: 'St. Louis',
  lon: -90.29568,
  lat: 38.65753,
  match: 'directional',
  confidence: 0.6
};

const directionalSouth = { ...directionalNorth, label: 'S Skinker Blvd', lat: 38.63862 };

function mountBox(modelValue = 'page ave') {
  return mount(SaSearchBox, {
    props: { modelValue, entries: [] },
    global: { mocks: { $t: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key) } }
  });
}

describe('SaSearchBox below-threshold fallback', () => {
  beforeEach(() => {
    geocodeAddress.mockReset();
    suggestAddresses.mockReset();
    suggestAddresses.mockResolvedValue([]);
  });

  it('renders sub-threshold candidates in their own "Did you mean" group', async () => {
    const wrapper = mountBox('page ave');
    await wrapper.setData({ focused: true, remoteSuggestions: [suffixSuggestion] });

    expect(wrapper.vm.placeItems).toHaveLength(0);
    expect(wrapper.vm.suggestionItems.map(i => i.place.label)).toEqual(['Page Blvd']);

    const group = wrapper.get('.sa-cmd-group-suggest');
    expect(group.text()).toContain('sa.home.didYouMeanGroup');
    expect(group.text()).toContain('Page Blvd');
  });

  it('offers both sides of a directional pair rather than choosing one', async () => {
    const wrapper = mountBox('skinker blvd');
    await wrapper.setData({ focused: true, remoteSuggestions: [directionalNorth, directionalSouth] });

    expect(wrapper.vm.suggestionItems.map(i => i.place.label)).toEqual(['N Skinker Blvd', 'S Skinker Blvd']);
    expect(wrapper.vm.placeItems).toHaveLength(0);
  });

  it('keeps exact and interpolated hits in the places group, where they resolve', async () => {
    const wrapper = mountBox('1520 market st');
    await wrapper.setData({ focused: true, remoteSuggestions: [exactHit, interpolatedHit] });

    expect(wrapper.vm.placeItems.map(i => i.place.label)).toEqual([
      '4100 Delmar Blvd, St. Louis, MO 63108',
      '1520 Market St, St. Louis, MO 63103'
    ]);
    expect(wrapper.vm.suggestionItems).toHaveLength(0);
    // The interpolated hit says where it came from, so an approximate point is
    // never passed off as a surveyed one.
    expect(wrapper.text()).toContain('within the 1500-1598 block');
  });

  it('clicking a suggestion resolves it, so it is an offer and not a dead end', async () => {
    const wrapper = mountBox('page ave');
    await wrapper.setData({ focused: true, remoteSuggestions: [suffixSuggestion] });

    await wrapper.get('.sa-cmd-group-suggest .sa-cmd-row').trigger('mousedown');
    expect(wrapper.emitted('selectPlace')?.[0]?.[0]).toMatchObject({ label: 'Page Blvd' });
  });

  it('offers a did-you-mean on submit instead of resolving a sub-threshold hit', async () => {
    geocodeAddress.mockResolvedValue([suffixSuggestion]);
    const wrapper = mountBox('4100 page ave');

    await wrapper.vm.onSubmit();

    expect(wrapper.emitted('selectPlace')).toBeUndefined();
    expect(wrapper.vm.geoSuggestion).toMatchObject({ label: 'Page Blvd' });
    expect(wrapper.vm.geoError).toBe('');

    const button = wrapper.get('.sa-search-didyoumean');
    expect(button.text()).toContain('sa.home.didYouMean');
    expect(button.text()).toContain('Page Blvd');

    await button.trigger('click');
    expect(wrapper.emitted('selectPlace')?.[0]?.[0]).toMatchObject({ label: 'Page Blvd' });
  });

  it('resolves an interpolated hit on submit like any other address', async () => {
    geocodeAddress.mockResolvedValue([interpolatedHit]);
    const wrapper = mountBox('1520 market st');

    await wrapper.vm.onSubmit();

    expect(wrapper.emitted('selectPlace')?.[0]?.[0]).toMatchObject({
      label: '1520 Market St, St. Louis, MO 63103',
      approximate: true
    });
    expect(wrapper.vm.geoSuggestion).toBeNull();
  });

  it('falls back to the plain not-found only when there is nothing to suggest', async () => {
    geocodeAddress.mockResolvedValue([]);
    const wrapper = mountBox('9999 zzzqqq st');

    await wrapper.vm.onSubmit();

    expect(wrapper.vm.geoSuggestion).toBeNull();
    expect(wrapper.vm.geoError).toContain('9999 zzzqqq st');
    expect(wrapper.find('.sa-search-didyoumean').exists()).toBe(false);
    expect(wrapper.get('.sa-search-hint').attributes('role')).toBe('alert');
  });

  it('clears a stale did-you-mean as soon as the query changes', async () => {
    geocodeAddress.mockResolvedValue([suffixSuggestion]);
    const wrapper = mountBox('4100 page ave');
    await wrapper.vm.onSubmit();
    expect(wrapper.vm.geoSuggestion).not.toBeNull();

    await wrapper.setProps({ modelValue: '4100 delmar blvd' });
    expect(wrapper.vm.geoSuggestion).toBeNull();
  });
});
