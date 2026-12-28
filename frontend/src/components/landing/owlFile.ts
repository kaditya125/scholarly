// ?v= makes returning browsers fetch a replaced model instead of a cached one; bump it with the file.
const MODEL_URL = '/models/sadhya-owl.glb?v=2';

let coming: Promise<ArrayBuffer> | null = null;

/**
 * Starts the owl's download, or joins the one already running. Kept apart from the 3D code so the
 * file and that code travel side by side instead of one after the other.
 */
export function fetchOwl(): Promise<ArrayBuffer> {
  coming ??= fetch(MODEL_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`Owl model: ${res.status}`);
      return res.arrayBuffer();
    })
    .catch((err) => {
      coming = null; // the next caller tries again
      throw err;
    });
  return coming;
}

/** The downloaded file, handed over once so it does not stay in memory after the owl is built. */
export async function takeOwl(): Promise<ArrayBuffer> {
  const file = await fetchOwl();
  coming = null;
  return file;
}
