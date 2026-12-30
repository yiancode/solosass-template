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
  disabled?: boolean;
  selectedModel: string;
  onModelChange: (model: string) => void;
}

export function ModelSelector({ disabled, selectedModel, onModelChange }: ModelSelectorProps) {
  const t = useTranslations("ai");
  const models = getEnabledModels();

  return (
    <Select disabled={disabled} value={selectedModel} onValueChange={onModelChange}>
      <SelectTrigger
        className="min-w-0 w-full rounded-xl sm:w-64 data-[size=default]:h-11 [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:flex-1"
        aria-label={t("selectModel")}
      >
        <SelectValue placeholder={t("selectModel")} />
      </SelectTrigger>
      <SelectContent className="max-w-[calc(100vw-2rem)] rounded-xl">
        {models.map((model) => (
          <SelectItem className="min-h-11 rounded-lg" key={model.id} value={model.id}>
            <div className="flex min-w-0 items-center justify-between gap-2 w-full">
              <span className="truncate font-medium">{model.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {t("estimateShort", { count: estimateMessageCredits(model.id) })}
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
