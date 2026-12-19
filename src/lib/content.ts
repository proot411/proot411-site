/** Raw markdown, bundled at build time. */
const modules = import.meta.glob("/content/**/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
}) as Record<string, string>;

export function getContent(repo: string, path: string): string | null {
  return modules[`/content/${repo}/${path}`] ?? null;
}

export function getReadme(repo: string): string {
  return getContent(repo, "README.md") ?? "";
}

export function getAgents(repo: string): string | null {
  return getContent(repo, "AGENTS.md");
}

export type DocRef = { path: string; name: string; source: string };

export function getDocs(repo: string): DocRef[] {
  const prefix = `/content/${repo}/docs/`;
  return Object.entries(modules)
    .filter(([key]) => key.startsWith(prefix))
    .map(([key, source]) => {
      const name = key.slice(prefix.length);
      return { path: `docs/${name}`, name, source };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
