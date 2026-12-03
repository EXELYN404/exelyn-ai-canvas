import { Pre } from "#/ui/pre";
import { skillDisplayText } from "#/extensions/exelyn/branding";

interface SystemMessageContentProps {
  content: string;
}

export function SystemMessageContent({ content }: SystemMessageContentProps) {
  return (
    <Pre
      size="small"
      font="mono"
      lineHeight="relaxed"
      padding="medium"
      className="text-text-tertiary"
    >
      {skillDisplayText(content)}
    </Pre>
  );
}
