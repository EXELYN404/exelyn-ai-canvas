import { useMemo } from "react";
import { useEventStore } from "#/stores/use-event-store";
import {
  chooseSandpackTemplate,
  collectSandpackFiles,
  SANDPACK_STARTER_FILES,
  type SandpackFileMap,
} from "#/utils/sandpack-files";

export interface SandpackProject {
  files: SandpackFileMap;
  template: ReturnType<typeof chooseSandpackTemplate>;
  isStarter: boolean;
}

export function useSandpackProject(): SandpackProject {
  const events = useEventStore((state) => state.events);

  return useMemo(() => {
    const collected = collectSandpackFiles(events);
    const isStarter = Object.keys(collected).length === 0;
    const files = isStarter
      ? (SANDPACK_STARTER_FILES as SandpackFileMap)
      : collected;
    return {
      files,
      template: chooseSandpackTemplate(files),
      isStarter,
    };
  }, [events]);
}
