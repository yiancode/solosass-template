"use client";

import { useTranslations } from "next-intl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { estimateMessageCredits } from "@/lib/ai/metering";
import { getEnabledModels } from "@/lib/ai/models";

interface ModelSelectorProps {
  selectedModel: string;
  onModelChange: (model: string) => void;
}

export function ModelSelector({ selectedModel, onModelChange }: ModelSelectorProps) {
  const t = useTranslations("ai");
  const models = getEnabledModels();

  return (
    <Select value={selectedModel} onValueChange={onModelChange}>
      <SelectTrigger
        className="w-full sm:w-60 data-[size=default]:h-10"
        aria-label={t("selectModel")}
      >
        <SelectValue placeholder={t("selectModel")} />
      </SelectTrigger>
      <SelectContent>
        {models.map((model) => (
          <SelectItem key={model.id} value={model.id}>
            <div className="flex items-center justify-between gap-4 w-full">
              <span>{model.name}</span>
              <span className="text-xs text-muted-foreground">
                {t("estimateShort", { count: estimateMessageCredits(model.id) })}
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
