// Everything the page does.

// Keep --header-h equal to the fixed header's height, so sections clear it.
const header = document.getElementById('site-header');
if (header) {
  const setH = () => document.documentElement.style.setProperty('--header-h', header.offsetHeight + 'px');
  setH(); new ResizeObserver(setH).observe(header);
}

// Fade things up as they scroll into view. Items in a [data-stagger] grid follow each other along the row.
{
  for (const group of document.querySelectorAll('[data-stagger]')) {
    [...group.children].forEach((el, i) => el.style.setProperty('--d', (i % Number(group.dataset.stagger)) * 70 + 'ms'));
  }
  const items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach((el) => seen.observe(el));
  } else items.forEach((el) => el.classList.add('in'));
}

// Design controls (a Leva panel for the background colour): on this computer, or anywhere with ?controls in the address.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || new URLSearchParams(location.search).has('controls')) {
  import('/controls.js').catch((err) => console.error('Controls failed to load', err));
}

// Patch forms: send to Formspark without leaving the page, then leave only a thank-you on the patch.
for (const form of document.querySelectorAll('form.patch')) {
  const button = form.querySelector('button');
  const thanks = form.querySelector('.patch-thanks');
  const message = form.parentElement.querySelector('.patch-message');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    button.disabled = true;
    message.textContent = '';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error('Formspark returned ' + response.status);
      form.reset();
      for (const el of form.children) el.hidden = el !== thanks;
      thanks.focus();
    } catch (err) {
      console.error(err);
      message.textContent = 'Something went wrong. Please try again.';
    } finally {
      button.disabled = false;
    }
  });
}
