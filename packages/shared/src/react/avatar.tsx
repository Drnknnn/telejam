export function Avatar({
  name,
  color,
  image,
  size = 36,
}: {
  name: string;
  color: string;
  image: string | null;
  size?: number;
}) {
  const style = { width: size, height: size };
  if (image) return <img src={image} alt="" style={style} className="shrink-0 rounded-full object-cover" />;
  return (
    <span
      aria-hidden
      style={{ ...style, background: color, fontSize: size * 0.42 }}
      className="grid shrink-0 place-items-center rounded-full font-bold text-ink"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
