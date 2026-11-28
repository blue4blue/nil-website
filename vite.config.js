import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const page = (path) => resolve(import.meta.dirname, path);

export default defineConfig({
  // relative URLs, so the built site works from any folder or sub-path
  base: './',
  build: {
    rolldownOptions: {
      input: {
        home: page('index.html'),
        join: page('join/index.html'),
      },
    },
  },
});
