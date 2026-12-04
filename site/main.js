const root = document.documentElement;
const toggle = document.querySelector('[data-theme-toggle]');
const barColor = document.querySelector('meta[name="theme-color"]');

function setTheme(theme) {
	root.dataset.theme = theme;
	barColor.content = theme === 'dark' ? '#1d3a2a' : '#dff3e6';
	toggle.setAttribute('aria-pressed', String(theme === 'dark'));
	try {
		localStorage.setItem('theme', theme);
	} catch {
		// Storage blocked: the choice lasts for this page only.
	}
}

toggle.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
toggle.addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'));

const dialog = document.querySelector('[data-lightbox]');
const large = dialog.querySelector('img');
let opener = null;

document.querySelectorAll('[data-gallery] button').forEach((button) => {
	button.addEventListener('click', () => {
		const img = button.querySelector('img');
		opener = button;
		large.src = img.currentSrc || img.src;
		large.alt = img.alt;
		dialog.showModal();
	});
});

dialog.addEventListener('close', () => opener?.focus());
dialog.addEventListener('click', (event) => {
	if (event.target === dialog) dialog.close();
});
