import fs from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

// lets the tracing page (localhost:5173/?trace) save your outlines into the project.
// a web page can't write files by itself, so the dev server does it: the page sends the outlines
// to /__outlines, and this writes them to src/outlines.json. only runs on your laptop ('serve')
function saveOutlines(): Plugin {
  const file = 'src/outlines.json'
  return {
    name: 'save-outlines',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__outlines', (req, res) => {
        if (req.method === 'POST') {
          let body = ''
          req.on('data', (chunk) => (body += chunk))
          req.on('end', () => {
            try {
              // parse and re-write it, so a broken message can never wreck the file
              fs.writeFileSync(file, JSON.stringify(JSON.parse(body)) + '\n')
              res.end('ok')
            } catch {
              res.statusCode = 400
              res.end('not valid')
            }
          })
        } else {
          res.setHeader('Content-Type', 'application/json')
          res.end(fs.existsSync(file) ? fs.readFileSync(file) : '{}')
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // the published site lives at hillaryyang.github.io/lunch/, so built links start with /lunch/.
  // the dev server stays at localhost:5173/ as before
  base: command === 'build' ? '/lunch/' : '/',
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react(), saveOutlines()],
}))
