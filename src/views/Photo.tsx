// A family photo filling its panel (3 × 2), cropped to fit. Re-rendered and
// pushed when the next one is picked.
export function Photo({ children }: { children: unknown }) {
  return (
    <section class="panel photo" data-widget="photo">
      {children}
    </section>
  );
}

export function PhotoBody({ name }: { name?: string }) {
  if (!name) return <p class="photo-empty muted">Add photos to the photos folder</p>;
  return <img class="photo-img" src={`/photos/${encodeURIComponent(name)}`} alt="" />;
}
