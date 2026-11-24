import '@fontsource-variable/bodoni-moda/wght.css';
import '@fontsource-variable/bodoni-moda/wght-italic.css';
import '@fontsource-variable/instrument-sans/standard.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';

// Type first: both the press and the static fallback set their prints in these faces.
const fonts = Promise.all([
  document.fonts.load('900 100px "Bodoni Moda Variable"'),
  document.fonts.load('italic 400 100px "Bodoni Moda Variable"'),
  document.fonts.load('400 100px "Bodoni Moda Variable"'),
  document.fonts.load('500 14px "Instrument Sans Variable"'),
  document.fonts.load('500 11px "IBM Plex Mono"'),
]).catch(() => undefined);

function webgl2() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

const fallback = () => import('./fallback').then((m) => m.showFallback());

fonts.then(() => {
  if (!webgl2() || new URLSearchParams(location.search).has('static')) return fallback();
  return import('./press').catch((err) => {
    console.error('Make-ready: the press could not start, showing the static edition.', err);
    return fallback();
  });
});
