/**
 * "Welcome back" sign-in pages (customers and kitchens): on computers the form sits beside a food picture; on phones
 * only the form shows, and the picture is never fetched (it is loaded through `<picture media>`, like the home page
 * hero). The pictures are illustrations made with Stable Diffusion XL, captioned as such, never a kitchen's own food.
 */
export function SplitSignIn({
  picture,
  line,
  children,
}: {
  /** A picture under /images, at least 800 px wide. */
  picture: string;
  /** One short line over the picture. */
  line: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 pt-6 pb-16 lg:grid-cols-2 lg:items-stretch lg:pt-10">
      <figure className="relative hidden overflow-hidden rounded-3xl lg:block" aria-hidden="true">
        <picture>
          <source media="(min-width: 1024px)" srcSet={picture} />
          <img
            src="data:image/gif;base64,R0lGODlhAQABAAAAACw="
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        </picture>
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <figcaption className="absolute inset-x-0 bottom-0 p-8 text-white">
          <p className="font-display text-3xl leading-tight">{line}</p>
          <p className="mt-2 text-sm text-white/80">Illustration</p>
        </figcaption>
      </figure>
      <div className="mx-auto w-full max-w-md lg:flex lg:flex-col lg:justify-center lg:py-10">
        <div className="space-y-6 rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
          {children}
        </div>
      </div>
    </div>
  );
}
