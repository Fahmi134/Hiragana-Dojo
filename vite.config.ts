import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function inlineAssetsPlugin(): Plugin {
  return {
    name: 'inline-assets-for-file-protocol',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const htmlAsset = bundle['index.html']
      if (!htmlAsset || htmlAsset.type !== 'asset') return
      let html = String(htmlAsset.source)

      // Strip the file:// redirect script that only applies to raw source index.html
      html = html.replace(
        /<!--\s*FILE_REDIRECT_START\s*-->[\s\S]*?<!--\s*FILE_REDIRECT_END\s*-->/g,
        ''
      )

      const inlinedScripts: string[] = []

      for (const [fileName, item] of Object.entries(bundle)) {
        const escapedName = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        if (item.type === 'asset' && fileName.endsWith('.css')) {
          const cssTag = new RegExp(`<link[^>]*href="[^"]*${escapedName}"[^>]*>`, 'g')
          html = html.replace(cssTag, () => `<style>${String(item.source)}</style>`)
          delete bundle[fileName]
        } else if (item.type === 'chunk' && item.isEntry) {
          const scriptTag = new RegExp(
            `<script[^>]*src="[^"]*${escapedName}"[^>]*></script>`,
            'g'
          )
          html = html.replace(scriptTag, '')
          const safeCode = item.code.replace(/<\/script>/gi, '<\\/script>')
          inlinedScripts.push(`<script>${safeCode}</script>`)
          delete bundle[fileName]
        }
      }

      html = html.replace(/<link rel="modulepreload"[^>]*>/g, '')
      if (inlinedScripts.length > 0) {
        html = html.replace('</body>', () => `${inlinedScripts.join('\n')}\n</body>`)
      }
      htmlAsset.source = html
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), inlineAssetsPlugin()],
  build: {
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: 'iife',
      },
    },
  },
})
