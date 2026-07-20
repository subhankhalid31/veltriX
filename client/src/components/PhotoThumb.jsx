function initials(name) {
  if (!name) return "?";
  return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}

export default function PhotoThumb({ src, name, size = 34 }) {
  const style = {
    width: size,
    height: size,
    borderRadius: "50%",
    objectFit: "cover",
    border: "1px solid var(--rule)",
    flexShrink: 0,
  };
  if (src) {
    return <img src={src} alt={name || "photo"} style={style} />;
  }
  return (
    <div
      style={{
        ...style,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--parchment-dim)",
        color: "var(--muted)",
        fontFamily: "var(--font-mono)",
        fontSize: size * 0.36,
        fontWeight: 600,
      }}
    >
      {initials(name)}
    </div>
  );
}
