<template>
  <figure
    class="sa-voxel-shell"
    @pointerenter="$emit('interact')"
  >
    <div ref="stage" class="sa-voxel-mount" />
    <figcaption class="sa-voxel-caption">{{ $t('sa.voxel.caption') }}</figcaption>
  </figure>
</template>

<script>
import { defineComponent } from 'vue';
import '../theme/saVoxel.css';
import { createSaVoxelDiorama } from '../utils/saVoxelRenderer';

let cachedDataPromise = null;

function loadVoxelData() {
  if (!cachedDataPromise) {
    const base = import.meta.env.BASE_URL || '/';
    cachedDataPromise = fetch(`${base.replace(/\/+$/, '')}/data/cameron_hero_voxel.json`)
      .then(res => (res.ok ? res.json() : null))
      .catch(() => null);
  }
  return cachedDataPromise;
}

export default defineComponent({
  name: 'SaVoxelHero',
  emits: ['selectPlace', 'interact'],
  data() {
    return {
      isCompact: false
    };
  },
  mounted() {
    this._mounted = true;
    const mq = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(max-width: 991.98px)')
      : null;
    this.isCompact = Boolean(mq?.matches);
    this.mountDiorama();
  },
  beforeUnmount() {
    this._mounted = false;
    this._diorama?.destroy?.();
    this._diorama = null;
  },
  methods: {
    async mountDiorama() {
      const data = await loadVoxelData();
      if (!this._mounted || !data || !this.$refs.stage) {
        return;
      }
      this._diorama?.destroy?.();
      this._diorama = createSaVoxelDiorama(this.$refs.stage, data, {
        angle: 1,
        compact: this.isCompact,
        onExploreLandmark: lm => {
          if (!lm || !Number.isFinite(lm.lon) || !Number.isFinite(lm.lat)) {
            return;
          }
          this.$emit('selectPlace', {
            kind: 'landmark',
            kindLabel: lm.cat || 'Landmark',
            label: lm.name,
            subtitle: lm.addr || 'Cameron County, TX',
            lon: lm.lon,
            lat: lm.lat,
            source: 'diorama'
          });
        }
      });
    }
  }
});
</script>

<style lang="scss">
@import "../theme/variables.scss";

.sa-voxel-shell {
  width: 100%;
  min-width: 0;
  margin: 0;
}

.sa-voxel-mount {
  width: 100%;
}

.sa-voxel-caption {
  margin: 0.5rem 0 0;
  color: $sa-muted;
  font-size: 0.78rem;
  line-height: 1.45;
}
</style>
