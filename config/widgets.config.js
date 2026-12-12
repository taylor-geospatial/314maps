import { defineAsyncComponent } from 'vue';

// Mount the 956maps civic footer cleanly at upstream's footer-start hook.
// Attribution and copy date live subtly in SaFooter (no top disclaimer banner).
export default {
  'footer-start': [
    {
      id: 'SaFooter',
      component: defineAsyncComponent(() => import('../src/components/SaFooter.vue'))
    }
  ]
};
