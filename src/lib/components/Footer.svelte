<footer class="site-footer">
	<div class="footer-inner">
		<p class="footer-text">
			This site was generated with AI.
			<a href="https://stumburs.github.io/ai" target="_blank" rel="noopener noreferrer">
				Read my rant about it.
			</a>
		</p>
	</div>
</footer>

<style lang="scss">
	@use '../styles/mixins' as m;

	.site-footer {
		border-top: var(--border-width) solid var(--color-border);
		background: var(--color-bg-subtle);
	}

	.footer-inner {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--space-2) var(--space-6);
		width: 100%;
		max-width: var(--width-content);
		margin-inline: auto;
		padding: var(--space-5) var(--space-4);

		@include m.respond(md) {
			padding-inline: var(--space-6);
		}
	}

	.footer-text {
		margin: 0;
		color: var(--color-text-muted);
		font-size: var(--text-xs);
	}
</style>
