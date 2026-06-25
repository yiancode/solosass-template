import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";
import { Callout } from "./callout";
import { CodeBlock } from "./code-block";

function createHeading(level: 1 | 2 | 3 | 4) {
  const Tag = `h${level}` as const;
  const sizes = {
    1: "text-3xl font-bold mt-10 mb-4",
    2: "text-2xl font-semibold mt-8 mb-3 border-b pb-2",
    3: "text-xl font-semibold mt-6 mb-2",
    4: "text-lg font-semibold mt-4 mb-2",
  };
  return function Heading(props: ComponentPropsWithoutRef<typeof Tag>) {
    return <Tag className={cn(sizes[level], "scroll-mt-20 tracking-tight")} {...props} />;
  };
}

export const mdxComponents = {
  h1: createHeading(1),
  h2: createHeading(2),
  h3: createHeading(3),
  h4: createHeading(4),
  p: (props: ComponentPropsWithoutRef<"p">) => (
    <p className="leading-7 [&:not(:first-child)]:mt-4" {...props} />
  ),
  a: (props: ComponentPropsWithoutRef<"a">) => (
    <a
      className="font-medium text-primary underline underline-offset-4 hover:opacity-80"
      target={props.href?.startsWith("http") ? "_blank" : undefined}
      rel={props.href?.startsWith("http") ? "noopener noreferrer" : undefined}
      {...props}
    />
  ),
  ul: (props: ComponentPropsWithoutRef<"ul">) => (
    <ul className="my-4 ml-6 list-disc [&>li]:mt-2" {...props} />
  ),
  ol: (props: ComponentPropsWithoutRef<"ol">) => (
    <ol className="my-4 ml-6 list-decimal [&>li]:mt-2" {...props} />
  ),
  li: (props: ComponentPropsWithoutRef<"li">) => <li className="leading-7" {...props} />,
  blockquote: (props: ComponentPropsWithoutRef<"blockquote">) => (
    <blockquote
      className="mt-4 border-l-4 border-primary/30 pl-4 italic text-muted-foreground"
      {...props}
    />
  ),
  table: (props: ComponentPropsWithoutRef<"table">) => (
    <div className="my-6 w-full overflow-auto">
      <table className="w-full border-collapse text-sm" {...props} />
    </div>
  ),
  th: (props: ComponentPropsWithoutRef<"th">) => (
    <th className="border border-border px-4 py-2 text-left font-semibold" {...props} />
  ),
  td: (props: ComponentPropsWithoutRef<"td">) => (
    <td className="border border-border px-4 py-2" {...props} />
  ),
  hr: () => <hr className="my-8 border-border" />,
  img: (props: ComponentPropsWithoutRef<"img">) => (
    // biome-ignore lint/performance/noImgElement: MDX content images may be arbitrary external URLs.
    // biome-ignore lint/a11y/useAltText: alt may be provided via props
    <img className="my-6 rounded-lg border" {...props} />
  ),
  pre: CodeBlock,
  code: (props: ComponentPropsWithoutRef<"code">) => {
    // Inline code only (block code is handled by CodeBlock)
    const isInline = !props.className?.includes("language-");
    if (!isInline) return <code {...props} />;
    return (
      <code
        className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground"
        {...props}
      />
    );
  },
  strong: (props: ComponentPropsWithoutRef<"strong">) => (
    <strong className="font-semibold" {...props} />
  ),
  Callout,
};
