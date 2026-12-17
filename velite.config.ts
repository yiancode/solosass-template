import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypePrettyCode from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { defineCollection, defineConfig, s } from "velite";

const computedFields = <T extends { slug: string }>(data: T) => {
  const parts = data.slug.split("/");
  const filename = parts[parts.length - 1];
  const match = filename.match(/^(.+)\.(en|zh)$/);
  return {
    ...data,
    slugAsParams: match ? match[1] : filename,
    locale: match ? match[2] : "en",
  };
};

const docs = defineCollection({
  name: "Doc",
  pattern: "docs/**/*.mdx",
  schema: s
    .object({
      slug: s.path(),
      title: s.string().max(200),
      description: s.string().max(500),
      published: s.boolean().default(true),
      section: s.string().default("General"),
      order: s.number().default(999),
      body: s.mdx(),
      raw: s.raw(), // Markdown source, served through llms-full.txt
      toc: s.toc(),
    })
    .transform(computedFields),
});

const posts = defineCollection({
  name: "Post",
  pattern: "blog/**/*.mdx",
  schema: s
    .object({
      slug: s.path(),
      title: s.string().max(200),
      description: s.string().max(500),
      date: s.isodate(),
      published: s.boolean().default(true),
      image: s.string().optional(),
      category: s.string().optional(),
      tags: s.array(s.string()).default([]),
      author: s.string().default("SoloSaaS"),
      body: s.mdx(),
      raw: s.raw(),
      toc: s.toc(),
      metadata: s.metadata(),
    })
    .transform(computedFields),
});

export default defineConfig({
  root: "content",
  output: {
    data: ".velite",
    assets: "public/static",
    base: "/static/",
    name: "[name]-[hash:6].[ext]",
    clean: true,
  },
  collections: { docs, posts },
  mdx: {
    remarkPlugins: [remarkGfm],
    rehypePlugins: [
      rehypeSlug,
      [
        rehypePrettyCode,
        {
          theme: {
            light: "github-light",
            dark: "github-dark-dimmed",
          },
        },
      ],
      [
        rehypeAutolinkHeadings,
        {
          behavior: "wrap",
          properties: {
            className: ["subheading-anchor"],
            ariaLabel: "Link to section",
          },
        },
      ],
    ],
  },
});
