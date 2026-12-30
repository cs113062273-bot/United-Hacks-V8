import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const licenses = ['three', 'lucide', '@fontsource-variable/dm-sans', '@fontsource-variable/manrope']
const notices = ['LICENSE', ...licenses.map((name) => `node_modules/${name}/LICENSE`)]
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n\n')

export default defineConfig({
  plugins: [
    viteSingleFile(),
    {
      name: 'embedded-notices',
      apply: 'build',
      transformIndexHtml() {
        return [
          {
            tag: 'script',
            attrs: { type: 'text/plain', id: 'licenses' },
            children: notices,
            injectTo: 'body',
          },
        ]
      },
    },
  ],
})
