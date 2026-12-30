// Turns the Markdown files of this repo into a website. The files stay as they are.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type DefaultTheme, type MarkdownRenderer } from 'vitepress';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REPO = process.env.GITHUB_REPOSITORY ?? 'Ashiii27/learn-backend-development'; // set by GitHub Actions
const [owner = '', name = ''] = REPO.split('/');
const base = `/${name}/`;
const site = `https://${owner.toLowerCase()}.github.io${base}`;
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

/** From a file in the repo to its address on the site: Express/10-routing/README.md → /Express/10-routing/ */
const address = (file: string) =>
  '/' + (file === 'README.md' ? '' : file.replace(/README\.md$/, '').replace(/\.md$/, ''));

const plain = (markdown: string) =>
  markdown.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`_]/g, '').replace(/\s+/g, ' ').trim();
const heading = (text: string) => plain(/^# (.+)$/m.exec(text)?.[1] ?? '').replace(/^\d+b?\. /, '');

/** The order comes from ROADMAP.md, so it can't be wrong here. */
function sidebar(): DefaultTheme.SidebarItem[] {
  const stages = read('ROADMAP.md').split(/^## (?=Stage \d)/m).slice(1).map((part) => {
    const topics = [...part.split(/^## /m)[0]!.matchAll(/^\| (\d+b?) \| \[([^\]]+)\]\(\.\/([^)]+?)\/\)/gm)];
    return {
      text: part.split('\n')[0]!.replace(/^Stage (\d+): /, '$1 · '),
      collapsed: true,
      items: topics.map(([, , title, folder]) => ({
        text: title!,
        link: address(`${folder}/README.md`),
        collapsed: true,
        items: readdirSync(path.join(ROOT, folder!)).filter((f) => /^\d\d.*\.md$/.test(f)).sort()
          .map((f) => ({ text: heading(read(`${folder}/${f}`)), link: address(`${folder}/${f}`) })),
      })),
    };
  });
  return [
    { text: 'Roadmap', link: '/ROADMAP' },
    ...stages,
    { text: 'All in one project', items: [
      { text: 'The Express guide', link: '/production-grade-expressjs-backend-guide' },
      { text: 'Its code', link: address('Projects/production-api/README.md') },
      { text: 'Build your own: the ticket shop', link: address('Projects/33-projects/tickets/README.md') },
    ] },
  ];
}

function links(md: MarkdownRenderer) {
  md.core.ruler.push('repo-links', ({ tokens, env }) => {
    if (!env?.path) return; // only a title, without a file
    const here = path.dirname(env.path as string);
    for (const token of tokens.flatMap((t) => t.children ?? [])) {
      const href = token.type === 'link_open' ? token.attrGet('href') : null;
      if (!href || /^(#|\/|[a-z][a-z0-9+.-]*:)/i.test(href)) continue;
      const [target = '', anchor] = href.split('#');
      let file = path.relative(ROOT, path.resolve(here, decodeURI(target)));
      const isFolder = existsSync(path.join(ROOT, file)) && statSync(path.join(ROOT, file)).isDirectory();
      if (isFolder && existsSync(path.join(ROOT, file, 'README.md'))) file = path.join(file, 'README.md');
      token.attrSet('href', file.endsWith('.md') && !file.startsWith('website/')
        ? address(file) + (anchor ? `#${anchor}` : '')
        : `https://github.com/${REPO}/${isFolder ? 'tree' : 'blob'}/main/${file}`); // code: better on GitHub
    }
  });
}

/** Colouring 1,000 code blocks takes minutes, and VitePress asks for each one several times. */
function colourOnce(md: MarkdownRenderer) {
  const original = md.options.highlight!;
  const done = new Map<string, string>();
  md.options.highlight = (...args) => {
    const key = JSON.stringify(args);
    if (!done.has(key)) done.set(key, original(...args));
    return done.get(key)!;
  };
}

/** Vue would take {{ }} in a text for its own. */
function curlyBraces(md: MarkdownRenderer) {
  for (const rule of ['text', 'code_inline'] as const) {
    const original = md.renderer.rules[rule]!;
    md.renderer.rules[rule] = (...args) => original(...args).replaceAll('{{', '&#123;&#123;');
  }
}

function mermaid(md: MarkdownRenderer) {
  const fence = md.renderer.rules.fence!;
  md.renderer.rules.fence = (tokens, i, ...rest) => tokens[i]!.info.trim() === 'mermaid'
    ? `<Mermaid code="${encodeURIComponent(tokens[i]!.content)}" />`
    : fence(tokens, i, ...rest);
}

export default defineConfig({
  base,
  srcDir: '..',
  srcExclude: ['README.md', 'website/README.md', '**/node_modules/**', '**/.venv/**'],
  rewrites: (file) => (file === 'website/home.md' ? 'index.md' : file.replace(/README\.md$/, 'index.md')),
  cleanUrls: true,
  lastUpdated: true,
  lang: 'en',
  title: 'Learn Backend',
  titleTemplate: ':title | Learn Backend',
  description: 'A free backend course from zero to system design. You run code that looks right, see what really happens, and then fix it.',
  sitemap: { hostname: site },
  markdown: {
    config: (md) => { links(md); mermaid(md); curlyBraces(md); colourOnce(md); },
    // the same addresses for headings as on GitHub
    anchor: { slugify: (s) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, '').replace(/ /g, '-') },
    languageAlias: { gitignore: 'ini' },
  },

  transformPageData(page) {
    if (page.relativePath === 'index.md') return;
    const text = read(page.filePath);
    const topic = /^(.+\/\d+b?-[^/]+)\/\d\d.*\.md$/.exec(page.filePath)?.[1];
    const title = heading(text) + (topic ? ` · ${heading(read(`${topic}/README.md`))}` : '');
    const hook = plain(/^> (?!\*\*)([\s\S]*?)(?:\n\n|\n>\s*\n)/m.exec(text)?.[1]?.replace(/^> ?/gm, '') ?? '')
      .replace(/"([^"]*)"/g, '“$1”').replaceAll('"', ''); // VitePress doesn't escape them, and the text would end there
    return { title, ...(hook && { description: hook.length > 160 ? `${hook.slice(0, 157)}…` : hook }) };
  },
  transformHead: ({ pageData, title, description }) => {
    const url = site + pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '');
    return [
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:type', content: 'website' }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: description }],
      ['meta', { property: 'og:image', content: `https://raw.githubusercontent.com/${REPO}/main/.github/preview.png` }],
      ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ];
  },

  vite: {
    plugins: [{
      name: 'packages-for-pages', // the notes are outside this folder, and wouldn't find Vue
      enforce: 'pre',
      resolveId(id, importer, options) {
        const isOutside = importer && !importer.startsWith(path.join(ROOT, 'website'));
        if (isOutside && /^vue($|\/)/.test(id)) return this.resolve(id, import.meta.filename, { ...options, skipSelf: true });
      },
    }],
  },

  themeConfig: {
    nav: [
      { text: 'Roadmap', link: '/ROADMAP' },
      { text: 'The Express guide', link: '/production-grade-expressjs-backend-guide' },
      { text: 'Projects', link: address('Projects/33-projects/README.md') },
    ],
    sidebar: sidebar(),
    outline: [2, 3],
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: `https://github.com/${REPO}` }],
    editLink: { pattern: `https://github.com/${REPO}/edit/main/:path`, text: 'Found a mistake? Correct this page' },
    docFooter: { prev: false, next: false }, // the notes have their own
    footer: { message: 'Free to use, also at work and in courses. Code: MIT. Text: CC BY 4.0.' },
  },
});
