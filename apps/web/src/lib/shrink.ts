/** Was sich als Bild auswählen lässt */
export const IMAGE_TYPES = "image/png,image/jpeg,image/webp";

/** Verkleinert das Bild im Browser auf 160 × 160 Pixel, damit es klein genug für die Datenbank ist. */
export async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 160;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 160, 160);
  return canvas.toDataURL("image/webp", 0.85);
}
