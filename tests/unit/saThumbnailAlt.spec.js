import { describe, expect, it } from 'vitest';
import SaDatasetRow from '../../src/components/SaDatasetRow.vue';
import Thumbnails from '../../src/components/Thumbnails.vue';

// The UX review's accessibility pass found every thumbnail on the site
// rendering alt="" -- a screen-reader user heard nothing where sighted readers
// see a rendered map of the dataset. The alt must describe what the image IS,
// not restate the link text next to it.
describe('thumbnail alt text', () => {
  it('names the dataset and what the image shows on a catalog row', () => {
    const alt = title => SaDatasetRow.computed.thumbnailAlt.call({ displayTitle: title });
    expect(alt('Parcels')).toBe('Parcels map thumbnail');
    expect(alt('Vacancy & Blight Composite')).toBe('Vacancy & Blight Composite map thumbnail');
    expect(alt('')).toBe(' map thumbnail');
  });

  it('falls back to a generic description when a STAC preview has no title', () => {
    const alt = Thumbnails.methods.thumbnailAlt;
    expect(alt({ title: 'Tornado damage path' })).toBe('Tornado damage path preview image');
    expect(alt({ title: '   ' })).toBe('Dataset preview image');
    expect(alt({})).toBe('Dataset preview image');
    expect(alt(null)).toBe('Dataset preview image');
  });
});
