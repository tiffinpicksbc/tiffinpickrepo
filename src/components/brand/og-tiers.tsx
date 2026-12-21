/** The tiffin mark drawn with boxes, for generated PNG images. */
export function Tiers({ scale }: { scale: number }) {
  const tier = {
    width: 20 * scale,
    height: 6 * scale,
    borderRadius: 2.5 * scale,
    background: "#e8a317",
    border: `${1.6 * scale}px solid #1f1b16`,
    marginTop: 1.2 * scale,
  };
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "#fff8ec",
      }}
    >
      <div
        style={{
          width: 10 * scale,
          height: 5 * scale,
          borderTopLeftRadius: 5 * scale,
          borderTopRightRadius: 5 * scale,
          border: `${2.2 * scale}px solid #1f1b16`,
          borderBottom: "none",
        }}
      />
      <div style={tier} />
      <div style={tier} />
      <div style={tier} />
    </div>
  );
}
