# The website

Builds the notes into a website with [VitePress](https://vitepress.dev/). The Markdown files stay where they are, and the sidebar comes from [`ROADMAP.md`](../ROADMAP.md).

```bash
cd website
npm ci
npm run dev      # http://localhost:5173, changes show up at once
npm run build    # also finds links that lead nowhere
```

Every push to `main` publishes it, through [`site.yml`](../.github/workflows/site.yml).
