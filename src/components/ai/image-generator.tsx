"use client";

import { Download, ImageIcon, Loader2 } from "lucide-react";
import NextImage from "next/image";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { siteConfig } from "@/config/site.config";
import { IMAGE_SIZES, type ImageSize } from "@/lib/ai/image-sizes";
import { cn } from "@/lib/utils";

const dimensions = {
  "1024x1024": { label: "squareName", shape: "size-5" },
  "1536x1024": { label: "wideName", shape: "h-4 w-6" },
  "1024x1536": { label: "tallName", shape: "h-6 w-4" },
} as const;
const IMAGE_CREDITS = siteConfig.ai.image.credits;

interface ImageGeneratorProps {
  initialBalance: number;
}

export function ImageGenerator({ initialBalance }: ImageGeneratorProps) {
  const t = useTranslations("image");
  const promptField = useRef<HTMLTextAreaElement>(null);
  const [prompt, setPrompt] = useState("");
  const [size, setSize] = useState<ImageSize>("1024x1024");
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ url: string; prompt: string; size: ImageSize } | null>(
    null
  );
  const imageUrl = result?.url;
  const [balance, setBalance] = useState(initialBalance);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || !prompt.trim()) return;
    if (balance < IMAGE_CREDITS) {
      toast.error(t("needCredits", { count: IMAGE_CREDITS, balance }));
      return;
    }
    setError(undefined);
    setLoading(true);

    try {
      const res = await fetch("/api/ai/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, size }),
      });
      const data = await res.json();
      if (!res.ok || typeof data.url !== "string" || !data.url) {
        setError(
          res.status === 402
            ? t("needCredits", { count: IMAGE_CREDITS, balance: data.balance ?? balance })
            : t(res.status === 429 ? "rateLimited" : "generationFailed")
        );
        return;
      }
      setResult({ url: data.url, prompt, size });
      setBalance((b) => b - IMAGE_CREDITS);
      toast.success(t("imageGenerated"));
    } catch {
      setError(t("generationFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!imageUrl) return;
    const a = document.createElement("a");
    a.href = imageUrl;
    a.download = `image-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="workspace-page space-y-6">
      {/* Header */}
      <div className="page-heading flex flex-wrap items-center gap-3 justify-between">
        <h1 className="font-semibold">{t("title")}</h1>
        <span className="rounded-lg bg-brand/5 px-3 py-1.5 text-sm font-medium text-brand tabular-nums">
          {balance} {t("credits")}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(19rem,0.85fr)_minmax(0,1.35fr)]">
        {/* Controls */}
        <div className="surface space-y-5 p-5 sm:p-6 self-start">
          <form onSubmit={handleGenerate} className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="prompt">{t("prompt")}</Label>
                <button
                  type="button"
                  disabled={loading || !!prompt.trim()}
                  onClick={() => {
                    setError(undefined);
                    setPrompt(t("sample"));
                    promptField.current?.focus();
                  }}
                  className="py-1 text-sm text-brand enabled:hover:underline disabled:opacity-50"
                >
                  {t("example")}
                </button>
              </div>
              <textarea
                id="prompt"
                ref={promptField}
                disabled={loading}
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  setError(undefined);
                }}
                placeholder={t("promptPlaceholder")}
                required
                maxLength={4000}
                aria-describedby="prompt-length"
                rows={5}
                className="block w-full rounded-xl border border-input bg-background px-3 py-2 text-base sm:text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 resize-y min-h-32 leading-relaxed"
              />
              <p
                id="prompt-length"
                className="text-right text-xs tabular-nums text-muted-foreground"
              >
                {prompt.length} / 4000
              </p>
            </div>
            <fieldset disabled={loading} className="min-w-0">
              <legend className="mb-2 text-sm font-medium">{t("size")}</legend>
              <div className="grid grid-cols-3 gap-2">
                {IMAGE_SIZES.map((value) => (
                  <label
                    key={value}
                    className={cn(
                      "relative flex min-w-0 flex-col items-center gap-1.5 rounded-xl border px-1 py-3 text-center text-xs font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                      loading ? "opacity-60" : "cursor-pointer",
                      size === value ? "border-brand/60 bg-brand/5 text-brand" : "hover:bg-muted"
                    )}
                  >
                    <input
                      className="absolute inset-0 size-full cursor-pointer opacity-0"
                      type="radio"
                      name="image-size"
                      checked={size === value}
                      onChange={() => setSize(value)}
                      value={value}
                    />
                    <span aria-hidden="true" className="grid h-6 place-items-center">
                      <span
                        className={cn(
                          "rounded-[3px] border-[1.5px] border-current",
                          dimensions[value].shape
                        )}
                      />
                    </span>
                    <span>{t(dimensions[value].label)}</span>
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                {t("pixels", { size: size.replace("x", " × ") })}
              </p>
            </fieldset>
            {error && (
              <p role="alert" className="form-issue">
                {error}
              </p>
            )}
            <Button
              type="submit"
              className="h-11 w-full bg-brand-action text-white hover:bg-brand-action/90"
              disabled={loading || !prompt.trim()}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t("generating")}
                </>
              ) : (
                t("generateWithCredits", { count: IMAGE_CREDITS })
              )}
            </Button>
          </form>

          <p className="text-xs text-muted-foreground">
            {t("poweredBy", { model: siteConfig.ai.image.model, count: IMAGE_CREDITS })}
          </p>
        </div>

        {/* Result */}
        <div className="surface relative flex items-center justify-center min-h-56 lg:min-h-96 bg-[radial-gradient(var(--border)_0.9px,transparent_1px)] bg-size-[16px_16px]">
          {loading ? (
            <div aria-live="polite" className="text-center text-muted-foreground space-y-3">
              <Loader2 className="h-8 w-8 animate-spin mx-auto" />
              <p className="text-sm">{t("generatingDesc")}</p>
              <p className="text-xs">{t("generatingTime")}</p>
            </div>
          ) : result ? (
            <div className="w-full h-full p-4 flex flex-col items-center justify-center gap-4">
              <NextImage
                src={result.url}
                alt={result.prompt}
                width={result.size === "1536x1024" ? 1536 : 1024}
                height={result.size === "1024x1536" ? 1536 : 1024}
                className="max-w-full max-h-[min(72dvh,48rem)] object-contain rounded"
                unoptimized
              />
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-2 pl-3">
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t("pixels", { size: result.size.replace("x", " × ") })}
                </span>
                <Button variant="outline" onClick={handleDownload}>
                  <Download className="size-4" />
                  {t("download")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center text-muted-foreground space-y-2 p-5 max-w-xs">
              <ImageIcon className="size-14 p-4 bg-accent text-brand mx-auto mb-4 rounded-2xl" />
              <p className="font-medium text-foreground">{t("emptyState")}</p>
              <p className="text-sm leading-relaxed">{t("hint")}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
