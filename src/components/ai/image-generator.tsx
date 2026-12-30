"use client";

import { Download, ImageIcon, Loader2 } from "lucide-react";
import NextImage from "next/image";
import { useTranslations } from "next-intl";
import { useState } from "react";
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
  const [prompt, setPrompt] = useState("");
  const [size, setSize] = useState<ImageSize>("1024x1024");
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [balance, setBalance] = useState(initialBalance);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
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
    <div className="flex flex-col flex-1">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h1 className="font-semibold">{t("title")}</h1>
        <span className="text-sm text-muted-foreground">
          {balance} {t("credits")}
        </span>
      </div>

      <div className="flex flex-col lg:flex-row flex-1 gap-5 p-4 sm:p-6 max-w-5xl mx-auto w-full">
        {/* Controls */}
        <div className="lg:w-72 space-y-4 flex-shrink-0">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="prompt">{t("prompt")}</Label>
              <textarea
                id="prompt"
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  setError(undefined);
                }}
                placeholder={t("promptPlaceholder")}
                required
                rows={5}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 resize-none"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="image-size">{t("size")}</Label>
              <Select value={size} onValueChange={(v) => setSize(v as ImageSize)}>
                <SelectTrigger id="image-size" className="data-[size=default]:h-11">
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
        <div className="flex-1 flex items-center justify-center rounded-lg border bg-muted/20 min-h-52 lg:min-h-64">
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
            <div className="text-center text-muted-foreground space-y-2 p-5">
              <ImageIcon className="h-12 w-12 mx-auto opacity-20" />
              <p className="text-sm">{t("emptyState")}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
