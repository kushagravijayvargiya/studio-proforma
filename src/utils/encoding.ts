/**
 * Fixes common UTF-8 to Latin-1 mismatch artifacts (e.g., Ã© -> é)
 */
export const fixEncoding = (str: string | number | null | undefined): string => {
  if (str === null || str === undefined || str === '') return '';
  const stringVal = String(str);
  try {
    // This is a common trick to fix double-encoded UTF-8 strings
    // or strings read as Latin-1 instead of UTF-8
    return decodeURIComponent(escape(stringVal));
  } catch (e) {
    // If it fails, it might contain characters that escape() doesn't like
    // or it's already correctly encoded but not in a way this trick handles.
    // We can also do manual replacements for the most common ones if needed.
    return stringVal
      .replace(/Ã©/g, 'é')
      .replace(/Ã /g, 'à')
      .replace(/Ã¨/g, 'è')
      .replace(/Ã¹/g, 'ù')
      .replace(/Ã¢/g, 'â')
      .replace(/Ãª/g, 'ê')
      .replace(/Ã®/g, 'î')
      .replace(/Ã´/g, 'ô')
      .replace(/Ã»/g, 'û')
      .replace(/Ã§/g, 'ç')
      .replace(/Ã€/g, 'À')
      .replace(/Ãˆ/g, 'È')
      .replace(/Ã‰/g, 'É')
      .replace(/Ã™/g, 'Ù')
      .replace(/Ã‚/g, 'Â')
      .replace(/ÃŠ/g, 'Ê')
      .replace(/ÃŽ/g, 'Î')
      .replace(/Ã”/g, 'Ô')
      .replace(/Ã›/g, 'Û')
      .replace(/Ã‡/g, 'Ç');
  }
};
