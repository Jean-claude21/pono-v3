# @pono/images

The images of a project's site (spec 018b, D-031).

- The person's photos: sent from the console (file) or the assistant (public HTTPS address),
  reduced to 2000 px with their metadata removed, 24 per project.
- The agent's tools (served by `@pono/work` on the relay): find candidates (photos or the free
  library, with previews), place one in the repository, generate one. Every placed image gets a
  line in `CREDITS.md`.
- Sources come from the project's method (`quality.images`).
- Adapters (`@pono/adapter-images`): the free library, generation, resizing, a fetch limited to
  public addresses.
