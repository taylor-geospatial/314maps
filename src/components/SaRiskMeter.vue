<template>
  <div class="sa-meter-wrap" :class="{ 'is-open': expanded }">
    <div
      class="sa-meter-row"
      :class="{ 'is-interactive': clickableLens }"
      @click="onRowClick"
    >
      <span class="sa-meter-label">{{ label }}</span>

      <!-- Outside the city limits a city-only layer has nothing to measure, so it
           is NOT meter-rendered: an empty four-segment track reads as "we checked
           and it is fine", which is the opposite of the truth. -->
      <span v-if="cityOnly" class="sa-meter-cityonly">{{ cityOnlyNote }}</span>

      <span
        v-if="!cityOnly"
        class="sa-meter-track"
        :class="{ 'is-good': isGoodTier, 'is-pending': pending }"
        :aria-busy="pending ? 'true' : null"
        role="meter"
        :aria-label="label"
        aria-valuemin="0"
        aria-valuemax="3"
        :aria-valuenow="numericLevel"
        :aria-valuetext="word"
      >
        <span
          v-for="seg in 4"
          :key="seg"
          class="sa-meter-seg"
          :class="segClass(seg - 1)"
        />
      </span>

      <span v-if="!cityOnly" class="sa-meter-word" :class="wordClass">{{ word }}</span>

      <span v-if="!cityOnly && code" class="sa-meter-code">{{ code }}</span>

      <button
        type="button"
        class="sa-meter-info"
        :aria-expanded="expanded ? 'true' : 'false'"
        :aria-label="`More about ${label}`"
        @click.stop="expanded = !expanded"
      >
        i
      </button>
    </div>

    <div v-if="expanded" class="sa-meter-detail">
      <p class="sa-meter-meaning">{{ meaning }}</p>
      <div class="sa-meter-detail-foot">
        <span v-if="extraNote" class="sa-meter-extra">{{ extraNote }}</span>
        <StacLink
          v-if="linkData"
          :data="linkData"
          :title="linkTitle || label"
          :state="mapState"
          class="sa-meter-map-link"
          hideIcon
        >
          {{ $t('sa.home.location.openMap') }} &rsaquo;
        </StacLink>
      </div>
    </div>
  </div>
</template>

<script>
import { defineComponent } from 'vue';
import StacLink from './StacLink.vue';

export default defineComponent({
  name: 'SaRiskMeter',
  components: {
    StacLink
  },
  props: {
    label: {
      type: String,
      required: true
    },
    level: {
      type: Number,
      default: null
    },
    word: {
      type: String,
      default: 'Not mapped'
    },
    code: {
      type: String,
      default: ''
    },
    meaning: {
      type: String,
      default: ''
    },
    extraNote: {
      type: String,
      default: ''
    },
    linkData: {
      type: Object,
      default: null
    },
    linkTitle: {
      type: String,
      default: ''
    },
    mapState: {
      type: Object,
      default: null
    },
    clickableLens: {
      type: Boolean,
      default: false
    },
    // The underlying layer stops at the city line and this point is outside it.
    // Renders one muted sentence in place of the meter rather than a false zero.
    cityOnly: {
      type: Boolean,
      default: false
    },
    cityOnlyNote: {
      type: String,
      default: 'City of St. Louis data only'
    },
    // The reading for this row is still in flight (briefing stage-2 wave not
    // settled). Pulses the empty track instead of letting the no-data word
    // read as a verdict -- see meterPendingInfo() in saPlainLanguage.js.
    pending: {
      type: Boolean,
      default: false
    }
  },
  emits: ['selectLens'],
  data() {
    return {
      expanded: false
    };
  },
  computed: {
    numericLevel() {
      return Number.isFinite(this.level) ? Math.max(0, Math.min(3, this.level)) : 0;
    },
    filledCount() {
      if (!Number.isFinite(this.level)) {
        return 0;
      }
      return Math.max(1, Math.min(4, this.level + 1));
    },
    wordClass() {
      if (!Number.isFinite(this.level)) {
        return 'is-lvl-none';
      }
      return `is-lvl-${this.numericLevel}`;
    },
    // Level 0 is the "good" tier (lead mostly resolved, no vacancy nearby, a
    // strong market, minimal flood risk) -- distinct from no reading at all
    // (`level` is null/not finite: "Not mapped" for a genuinely evaluated-
    // and-outside-coverage reading, "Couldn't load this just now" for a
    // failed fetch), which must stay visually muted. Guarding on Number.isFinite
    // keeps the two from colliding: numericLevel alone clamps null to 0 too.
    isGoodTier() {
      return Number.isFinite(this.level) && this.numericLevel === 0;
    }
  },
  methods: {
    segClass(idx) {
      if (!Number.isFinite(this.level) || idx >= this.filledCount) {
        return 'is-empty';
      }
      return `is-fill-${this.numericLevel}`;
    },
    onRowClick() {
      if (this.clickableLens) {
        this.$emit('selectLens');
      }
      else {
        this.expanded = !this.expanded;
      }
    }
  }
});
</script>

<style lang="scss">
@import 'bootstrap/scss/mixins';
@import "../theme/variables.scss";

.sa-meter-wrap {
  border-bottom: 1px solid rgba($sa-ink, 0.06);

  &:last-of-type {
    border-bottom: 0;
  }
}

.sa-meter-row {
  display: grid;
  // The label column must be able to shrink AND the label itself must be able to
  // wrap: a fixed column plus `white-space: nowrap` made long labels ("Vacancy &
  // blight", "Lead service lines") overflow their grid track and paint on top of
  // the meter pills. minmax(0, …) lets the track shrink; wrapping does the rest.
  grid-template-columns: minmax(0, 7.25rem) auto minmax(4.75rem, auto) minmax(0, 1fr) 24px;
  align-items: center;
  gap: 0.6rem;
  min-height: 42px;
  padding: 0.35rem 0.2rem;
  border-radius: $sa-radius-sm;
  cursor: pointer;
  transition: background-color $sa-dur-quick $sa-ease-ui;

  &:hover {
    background-color: rgba($sa-canvas, 0.75);
  }

  &.is-interactive:hover .sa-meter-label {
    color: $sa-clay-dark;
  }
}

.sa-meter-label {
  min-width: 0;
  color: $sa-ink;
  font-size: 0.86rem;
  font-weight: 600;
  line-height: 1.25;
  overflow-wrap: break-word;
}

.sa-meter-track {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.sa-meter-seg {
  width: 22px;
  height: 8px;
  border-radius: 2px;
  background-color: $sa-sand;

  // Good (level 0): a vivid green pill, not the pale "minimal" stone a
  // severity ramp would use -- see the $sa-risk-good annotation in
  // variables.scss for why this is a different token than $sa-risk-0.
  &.is-fill-0 {
    background-color: $sa-risk-good;
  }

  &.is-fill-1 {
    background-color: $sa-risk-1;
  }

  &.is-fill-2 {
    background-color: $sa-risk-2;
  }

  &.is-fill-3 {
    background-color: $sa-risk-3;
  }
}

// Good tier: tint the remaining (unfilled) pills faint green instead of flat
// $sa-sand grey, so the whole track reads as "one good reading" rather than
// "one pill lit, three pills missing" -- the latter is what made a good result
// look like no-data in the first place. No-data rows (`level` not finite)
// never get `.is-good`, so they keep the plain grey track unchanged.
.sa-meter-track.is-good .sa-meter-seg.is-empty {
  background-color: $sa-risk-good-tint;
}

// Pending: the stage-2 read for this row is still in flight. The track pulses
// gently so "Checking…" reads as activity, not as a muted verdict.
.sa-meter-track.is-pending .sa-meter-seg {
  animation: sa-meter-pending 1.2s ease-in-out infinite;
}

@keyframes sa-meter-pending {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.45;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sa-meter-track.is-pending .sa-meter-seg {
    animation: none;
  }
}

.sa-meter-word {
  min-width: 0;
  font-size: 0.84rem;
  font-weight: 600;
  // The value now carries its own radius ("No service points within 400 m"), so
  // it must be allowed to wrap: `nowrap` forced the grid track wider than the
  // card at 390px and pushed the "i" button off the row.
  overflow-wrap: break-word;
  line-height: 1.25;

  // No reading at all stays muted grey -- this must never share a color with
  // a real tier, good or bad.
  &.is-lvl-none {
    color: $sa-muted;
  }

  // Good: vivid green, not grey. This was the bug -- a positive reading used
  // to print in the same $sa-muted grey as "Not mapped".
  &.is-lvl-0 {
    color: $sa-risk-good;
  }

  // Moderate: gold/ochre.
  &.is-lvl-1 {
    color: $sa-warning;
  }

  // Elevated: orange/clay, distinct from high -- previously levels 2 and 3
  // shared $sa-clay-dark (blue), so "High" and "Graded D" read as the same
  // severity despite different-colored pills.
  &.is-lvl-2 {
    color: $sa-elevated-text;
  }

  // High/severe: St. Louis brick red, matching the top of the pill ramp.
  &.is-lvl-3 {
    color: $sa-danger;
  }
}

// Spans the track, value and code tracks so the muted sentence reads as one
// statement rather than sitting in the value column like a measurement.
.sa-meter-cityonly {
  grid-column: 2 / 5;
  min-width: 0;
  color: $sa-muted;
  font-size: 0.82rem;
  font-style: italic;
  line-height: 1.3;
  overflow-wrap: break-word;
}

.sa-meter-code {
  min-width: 0;
  overflow: hidden;
  color: $sa-muted;
  font-size: 0.8rem;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sa-meter-info {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1px solid $sa-line;
  border-radius: $sa-radius-pill;
  background-color: $sa-paper;
  color: $sa-muted;
  font-family: $sa-font-display;
  font-size: 0.74rem;
  font-style: italic;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition: border-color $sa-dur-quick $sa-ease-ui, color $sa-dur-quick $sa-ease-ui;

  &:hover {
    border-color: $sa-ink-soft;
    color: $sa-ink;
  }
}

.sa-meter-detail {
  padding: 0.25rem 0.25rem 0.65rem 0.2rem;
}

.sa-meter-meaning {
  margin: 0;
  color: $sa-ink-soft;
  font-size: 0.83rem;
  line-height: 1.5;
}

.sa-meter-detail-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 0.75rem;
  margin-top: 0.35rem;
}

.sa-meter-extra {
  color: $sa-muted;
  font-size: 0.76rem;
}

.sa-meter-map-link {
  margin-left: auto;
  color: $sa-teal;
  font-size: 0.8rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    color: $sa-clay-dark;
    text-decoration: underline;
  }
}

// Below `sm` (the 390 px phone case) there is not enough width to keep the label,
// the four pills and the verdict word on one line without them colliding, so the
// row becomes two stacked lines -- label above, meter + verdict below -- with the
// info button spanning both. Explicit areas mean nothing can overlap regardless of
// how long a label gets.
@include media-breakpoint-down(sm) {
  .sa-meter-row {
    grid-template-columns: auto minmax(0, 1fr) 24px;
    grid-template-areas:
      "label    label    info"
      "track    word     info"
      "code     code     info"
      "cityonly cityonly info";
    row-gap: 0.3rem;
    column-gap: 0.5rem;
    padding: 0.5rem 0.2rem;
  }

  .sa-meter-label {
    grid-area: label;
  }

  .sa-meter-track {
    grid-area: track;
  }

  .sa-meter-word {
    grid-area: word;
    min-width: 0;
    overflow-wrap: break-word;
    white-space: normal;
  }

  .sa-meter-info {
    grid-area: info;
    align-self: center;
  }

  .sa-meter-seg {
    width: 18px;
  }

  // Was `display: none`, which was defensible when this column held a
  // restatement of the verdict. It now carries the radius the reading was taken
  // over ("41.6% unknown or lead within 400 m"), so hiding it on phones hid the
  // one number that makes the row self-explanatory. It gets its own line
  // instead, left-aligned under the meter rather than right-aligned off it.
  .sa-meter-code {
    grid-area: code;
    text-align: left;
    white-space: normal;
    overflow: visible;
    text-overflow: clip;
  }

  .sa-meter-cityonly {
    grid-area: cityonly;
    grid-column: auto;
  }
}
</style>
