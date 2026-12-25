// React Router decodes a URL parameter once, but also turns a leftover "%2F" into "/". Encoding twice
// keeps an entry named "a%2Fb" apart from the entry "b" in the folder "a".
const entryUrl = (entryPath) => `/pass/${encodeURIComponent(encodeURIComponent(entryPath))}`;

const entryPathFromParams = (params) => decodeURIComponent(params.passName);

export { entryUrl, entryPathFromParams };
