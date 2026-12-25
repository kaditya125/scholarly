let cachedFontEmbedCssPromise: Promise<string> | null = null;

/**
 * Builds self-contained @font-face CSS from our SAME-ORIGIN /fonts/*.woff2 files once,
 * preventing html-to-image from attempting cross-origin reads against Google Fonts
 * (which causes CORS SecurityErrors and stalls captures).
 */
export function loadSelfHostedFontEmbedCSS(): Promise<string> {
  if (cachedFontEmbedCssPromise) return cachedFontEmbedCssPromise;
  const faces: { family: string; style: string; weight: string; url: string }[] = [
    { family: 'Anton', style: 'normal', weight: '400', url: '/fonts/anton-latin-400.woff2' },
    { family: 'Instrument Serif', style: 'normal', weight: '400', url: '/fonts/instrument-serif-latin-400.woff2' },
    { family: 'Instrument Serif', style: 'italic', weight: '400', url: '/fonts/instrument-serif-latin-400-italic.woff2' },
    { family: 'IBM Plex Mono', style: 'normal', weight: '400', url: '/fonts/ibm-plex-mono-latin-400.woff2' },
    { family: 'IBM Plex Mono', style: 'normal', weight: '600', url: '/fonts/ibm-plex-mono-latin-600.woff2' },
    { family: 'IBM Plex Mono', style: 'normal', weight: '700', url: '/fonts/ibm-plex-mono-latin-700.woff2' },
    { family: 'Inter', style: 'normal', weight: '400', url: '/fonts/inter-latin-400.woff2' },
    { family: 'Inter', style: 'normal', weight: '600', url: '/fonts/inter-latin-600.woff2' },
    { family: 'Inter', style: 'normal', weight: '700', url: '/fonts/inter-latin-700.woff2' },
    { family: 'Caveat', style: 'normal', weight: '700', url: '/fonts/caveat-latin-700.woff2' },
  ];

  cachedFontEmbedCssPromise = Promise.all(
    faces.map(async (f) => {
      try {
        const res = await fetch(f.url);
        if (!res.ok) return '';
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        const b64 = btoa(binary);
        return `@font-face{font-family:'${f.family}';font-style:${f.style};font-weight:${f.weight};src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
      } catch {
        return '';
      }
    }),
  ).then((rules) => rules.filter(Boolean).join('\n'));

  return cachedFontEmbedCssPromise;
}
