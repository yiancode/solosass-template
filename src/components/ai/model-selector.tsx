"use client";

import { useTranslations } from "next-intl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { siteConfig } from "@/config/site.config";
import { getEnabledModels } from "@/lib/ai/providers";

interface ModelSelectorProps {
  selectedModel: string;
  onModelChange: (model: string) => void;
}

export function ModelSelector({ selectedModel, onModelChange }: ModelSelectorProps) {
  const t = useTranslations("ai");
  const models = getEnabledModels();

  return (
    <Select value={selectedModel} onValueChange={onModelChange}>
      <SelectTrigger className="w-48">
        <SelectValue placeholder={t("selectModel")} />
      </SelectTrigger>
      <SelectContent>
        {models.map((model) => (
          <SelectItem key={model.id} value={model.id}>
            <div className="flex items-center justify-between gap-4 w-full">
              <span>{model.name}</span>
              <span className="text-xs text-muted-foreground">
                {siteConfig.ai.creditsPerMessage[model.id] ?? model.creditsPerMessage}{" "}
                {t("creditsShort")}
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
