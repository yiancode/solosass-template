"use client";

import { Download, ImageIcon, Loader2 } from "lucide-react";
import NextImage from "next/image";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { siteConfig } from "@/config/site.config";
import type { ImageSize } from "@/lib/ai/image-sizes";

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
  const [imageUrl, setImageUrl] = useState<string | null>(null);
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
    setImageUrl(null);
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
      setImageUrl(data.url);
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
        <span className="text-sm text-muted-foreground">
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
                rows={5}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 resize-y min-h-32 leading-relaxed"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="image-size">{t("size")}</Label>
              <Select
                disabled={loading}
                value={size}
                onValueChange={(v) => setSize(v as ImageSize)}
              >
                <SelectTrigger id="image-size" className="w-full data-[size=default]:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1024x1024">{t("square")}</SelectItem>
                  <SelectItem value="1536x1024">{t("landscape")}</SelectItem>
                  <SelectItem value="1024x1536">{t("portrait")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-800 dark:text-red-200">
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

          {imageUrl && (
            <Button variant="outline" className="w-full" onClick={handleDownload}>
              <Download className="h-4 w-4 mr-2" />
              {t("download")}
            </Button>
          )}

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
          ) : imageUrl ? (
            <div className="w-full h-full p-4 flex items-center justify-center">
              <NextImage
                src={imageUrl}
                alt={prompt}
                width={size === "1536x1024" ? 1536 : 1024}
                height={size === "1024x1536" ? 1536 : 1024}
                className="max-w-full max-h-[min(72dvh,48rem)] object-contain rounded"
                unoptimized
              />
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
