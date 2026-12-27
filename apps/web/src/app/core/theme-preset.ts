import Aura from '@primeuix/themes/aura';
import { definePreset } from '@primeuix/themes';

const ZINC = Object.fromEntries([
  [0, '#ffffff'],
  ...[50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((step) => [step, `{zinc.${step}}`]),
]);

export const DARK_MODE_SELECTOR = '.app-dark';

export const OrderFlowPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '{indigo.50}',
      100: '{indigo.100}',
      200: '{indigo.200}',
      300: '{indigo.300}',
      400: '{indigo.400}',
      500: '{indigo.500}',
      600: '{indigo.600}',
      700: '{indigo.700}',
      800: '{indigo.800}',
      900: '{indigo.900}',
      950: '{indigo.950}',
    },
    colorScheme: {
      light: { surface: ZINC },
      dark: { surface: ZINC },
    },
  },
});
