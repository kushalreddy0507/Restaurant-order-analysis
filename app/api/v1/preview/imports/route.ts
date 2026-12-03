import { NextResponse } from "next/server";
import { previewCsvFile } from "@/lib/server/modules/imports/import.service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose a CSV file to preview." }, { status: 400 });
    }

    const preview = await previewCsvFile(file);
    return NextResponse.json(preview);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to read this file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
