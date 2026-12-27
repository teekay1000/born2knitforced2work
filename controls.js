// A small Leva panel for tuning the design. Loaded only on this computer or with ?controls in the address
// (see site.js). The colour you pick is remembered in this browser so it follows you from page to page;
// visitors still get the colour written in src/styles.css (--color-ice) until that is changed.
import React from 'https://esm.sh/react@18.3.1';
import { createRoot } from 'https://esm.sh/react-dom@18.3.1/client';
import { useControls, button, Leva } from 'https://esm.sh/leva@0.9.35?deps=react@18.3.1,react-dom@18.3.1';

const KEY = 'b2k-background-2';
const DEFAULT = '#ffffff';
const apply = (hex) => {
  document.documentElement.style.setProperty('--color-ice', hex);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hex);
};
const saved = localStorage.getItem(KEY) || DEFAULT;
apply(saved);

function Panel() {
  const [, set] = useControls(() => ({
    background: { value: saved, onChange: (hex) => { apply(hex); localStorage.setItem(KEY, hex); } },
    'copy hex': button((get) => navigator.clipboard?.writeText(get('background'))),
    reset: button(() => set({ background: DEFAULT })),
  }));
  return React.createElement(Leva, { fill: true, titleBar: { title: 'Design', drag: false }, collapsed: false });
}

const host = document.createElement('div');
host.style.cssText = 'position:fixed;right:12px;bottom:12px;width:280px;z-index:1000';   // bottom corner, clear of the nav
document.body.append(host);
createRoot(host).render(React.createElement(Panel));
