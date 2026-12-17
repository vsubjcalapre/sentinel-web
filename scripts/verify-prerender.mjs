import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const outputPublicDir = resolve(process.cwd(), '.output/public')

const EXPECTED_ROUTES = [
  {
    route: '/',
    file: 'index.html',
    requiredSnippets: ['BioMap Leyte', 'Makersphere', '/explore', '/privacy'],
  },
  {
    route: '/privacy',
    file: 'privacy/index.html',
    requiredSnippets: ['Privacy Notice', '1.1', 'December 17, 2026', '10173', 'privacy@makersphere.ph'],
  },
  {
    route: '/terms',
    file: 'terms/index.html',
    requiredSnippets: ['Terms of Use', 'CC BY-NC 4.0', 'Makersphere'],
  },
  {
    route: '/cookies',
    file: 'cookies/index.html',
    requiredSnippets: ['Cookie Policy', 'biomap_cookie_consent', 'Strictly Necessary'],
  },
  {
    route: '/data-deletion',
    file: 'data-deletion/index.html',
    requiredSnippets: ['Data Deletion', 'privacy@makersphere.ph', 'Anonymous Contributor'],
  },
]

const FORBIDDEN_SNIPPETS = [
  'exactLocation',
  'aiAnalysis',
  'contributorId',
  'mock-contributor',
  'mock-reviewer',
  'mock-administrator',
  'mock-newcomer',
]

const failures = []

for (const entry of EXPECTED_ROUTES) {
  const fullPath = resolve(outputPublicDir, entry.file)
  if (!existsSync(fullPath)) {
    failures.push(`[${entry.route}] Missing prerendered file: ${fullPath}`)
    continue
  }

  const html = readFileSync(fullPath, 'utf8')
  if (html.trim().length < 200) {
    failures.push(`[${entry.route}] Prerendered HTML looks empty or truncated (${html.length} bytes)`)
    continue
  }

  for (const snippet of entry.requiredSnippets) {
    if (!html.includes(snippet)) {
      failures.push(`[${entry.route}] Missing expected text: "${snippet}"`)
    }
  }

  for (const forbidden of FORBIDDEN_SNIPPETS) {
    if (html.includes(forbidden)) {
      failures.push(`[${entry.route}] Leaked forbidden token/field: "${forbidden}"`)
    }
  }
}

if (failures.length > 0) {
  console.error('Prerender verification failed:')
  for (const failure of failures) {
    console.error(`  - ${failure}`)
  }
  process.exit(1)
}

console.log(
  `Verified ${EXPECTED_ROUTES.length} prerendered routes in .output/public: ${EXPECTED_ROUTES.map((r) => r.route).join(', ')}`,
)
