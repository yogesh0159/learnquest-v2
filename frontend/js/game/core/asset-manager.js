export const THREE_MODULE_URLS = Object.freeze([
  "/vendor/three/three.module.js",
]);

/** Loads the first module that works. Only addresses of our own server: code from other servers is not run (see backend/utils/csp.js). */
export async function loadModuleWithFallback(urls, importer = (url) => import(url)) {
  let lastError = null;
  for (const url of urls) {
    try {
      return await importer(url);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("No asset module locations were provided");
}

export function loadThreeEngine(importer) {
  return loadModuleWithFallback(THREE_MODULE_URLS, importer);
}
