import React from "react";
import { M365LinkButton } from "#/components/M365LinkButton";

export default function IntegrationsSettingsScreen() {
  return (
    <div className="flex flex-col gap-6">
      <h3 className="text-lg font-medium">App Integrations</h3>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded-md border border-border p-4">
          <div>
            <p className="font-medium">Microsoft 365</p>
            <p className="text-sm text-tertiary-light">
              Connect Microsoft 365 and other apps
            </p>
          </div>
          <M365LinkButton />
        </div>
      </div>
    </div>
  );
}
