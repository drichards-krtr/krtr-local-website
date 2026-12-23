const WIDTHS = [224, 280, 448, 560, 640, 960] as const;
const DEFAULT_WIDTHS = [224, 448, 640, 960] as const;

// Only rewrite ordinary, versioned Cloudinary originals. Signed URLs,
// existing transformations, and other image providers retain their semantics.
export function thumbnailImage(src: string, sizes: string, widths: readonly number[] = DEFAULT_WIDTHS) {
  const match = src.match(/^(https:\/\/res\.cloudinary\.com\/[^/?#]+\/image\/upload\/)(v\d+\/[^?#]+)$/);
  if (!match || !widths.length || widths.some(width => !WIDTHS.includes(width as typeof WIDTHS[number]))) return { src };
  const url = (width: number) => `${match[1]}c_limit,w_${width}/f_auto/q_auto:good/${match[2]}`;
  return {
    src: url(widths.includes(448) ? 448 : widths[0]),
    srcSet: widths.map(width => `${url(width)} ${width}w`).join(", "),
    sizes,
  };
}
