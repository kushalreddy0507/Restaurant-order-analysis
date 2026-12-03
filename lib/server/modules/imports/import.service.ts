import { createCsvPreview } from "./csv";

const MAX_PREVIEW_BYTES = 8 * 1024 * 1024;

export async function previewCsvFile(file: File) {
  if (!file.name.toLowerCase().endsWith(".csv")) {
    throw new Error("Only CSV files are supported in this preview. Excel parsing is planned for the import backend.");
  }
  if (file.size === 0) throw new Error("This file is empty.");
  if (file.size > MAX_PREVIEW_BYTES) throw new Error("Choose a CSV file smaller than 8 MB for the preview.");

  const preview = createCsvPreview(await file.text());
  return { fileName: file.name, ...preview };
}
