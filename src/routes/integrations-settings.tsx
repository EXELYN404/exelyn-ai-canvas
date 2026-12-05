import React from "react";

export default function IntegrationsSettingsScreen() {
  return (
    <div className="flex flex-col gap-6">
      <h3 className="text-lg font-medium">App Integrations</h3>
      <div className="flex flex-col gap-4">
        <div className="rounded-md border border-border p-4">
          <p className="font-medium">Direct Office Document Generator</p>
          <p className="text-sm text-tertiary-light">
            Generate Excel (.xlsx) dan Word (.docx) langsung tanpa login pihak
            ketiga. Gunakan perintah di chat untuk membuat file.
          </p>
        </div>
      </div>
    </div>
  );
}
