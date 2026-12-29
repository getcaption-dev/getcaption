export async function readPhotoFile(source) {
  if (source instanceof HTMLCanvasElement)
    return { image: source, sx: 0, sw: source.width, sh: source.height };
  if (typeof source === "number") {
    const image = new Image();
    image.src = "/products.webp";
    await image.decode();
    const sw = image.naturalWidth / 3;
    return { image, sw, sh: image.naturalHeight, sx: source * sw };
  }
  if (
    source.size > 10485760 ||
    !["image/png", "image/jpeg", "image/webp"].includes(source.type)
  )
    throw Error();
  const image = await createImageBitmap(source);
  return { image, sx: 0, sw: image.width, sh: image.height };
}
