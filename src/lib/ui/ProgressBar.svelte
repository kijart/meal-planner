<div class="bar" data-testid="progress" aria-hidden="true"></div>

<style>
	.bar {
		position: fixed;
		inset: 0 0 auto;
		z-index: 20;
		height: 3px;
		overflow: hidden;
		background: var(--border);
	}

	.bar::after {
		content: '';
		display: block;
		width: 40%;
		height: 100%;
		background: var(--accent);
		animation: slide 1.1s ease-in-out infinite;
	}

	@keyframes slide {
		from {
			transform: translateX(-100%);
		}
		to {
			transform: translateX(250%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.bar::after {
			width: 100%;
			animation: none;
		}
	}
</style>
