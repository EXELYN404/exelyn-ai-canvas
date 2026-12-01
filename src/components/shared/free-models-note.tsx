import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { I18nKey } from "#/i18n/declaration";
import { PRODUCT_MODEL_LABEL } from "#/extensions/exelyn/branding";

/** `modelIds` stays in the signature for callers; the UI only names the product model. */
export function FreeOpenHandsModelsNote({
  modelIds: _modelIds,
}: {
  modelIds: Iterable<string>;
}) {
  const { t } = useTranslation("openhands");

  return (
    <p
      data-testid="openhands-free-models-note"
      className="flex items-start gap-2 text-xs text-warning"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <span>
        {t(I18nKey.SETTINGS$OPENHANDS_FREE_MODELS_NOTE, {
          ids: PRODUCT_MODEL_LABEL,
        })}
      </span>
    </p>
  );
}
