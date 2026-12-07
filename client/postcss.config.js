import { fileURLToPath } from 'node:url';

// Point Tailwind at this folder's config, whichever folder the dev server is started from.
const tailwindConfig = fileURLToPath(new URL('./tailwind.config.js', import.meta.url));

export default {
  plugins: {
    tailwindcss: { config: tailwindConfig },
    autoprefixer: {},
  },
};
