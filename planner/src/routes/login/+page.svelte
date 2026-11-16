<script lang="ts">
	import { enhance } from '$app/forms';
	import { asset } from '$app/paths';
	import BusyLabel from '#lib/ui/BusyLabel.svelte';
	import ErrorBanner from '#lib/ui/ErrorBanner.svelte';
	import { createPending } from '#lib/ui/pending.svelte.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let passwordInput: HTMLInputElement | undefined = $state();
	let password = $state('');
	$effect(() => {
		passwordInput?.focus();
	});
	const entering = createPending({
		after: (result) => {
			if (result.type !== 'failure') return;
			password = '';
			passwordInput?.focus();
		}
	});
</script>

<svelte:head>
	<title>Entrar · Meal Planner</title>
</svelte:head>

<section class="card login" aria-labelledby="login-heading">
	<img src={asset('logo.svg')} alt="" width="64" height="64" />
	<h1 id="login-heading">Entrar</h1>
	{#if form?.error}
		<ErrorBanner message={form.error} />
	{/if}
	<form method="POST" action="?/login" use:enhance={entering.submit}>
		<input type="hidden" name="next" value={data.next} />
		<!-- Gives password managers a fixed account name to store the password under. -->
		<div class="visually-hidden" aria-hidden="true">
			<label for="username">Usuario</label>
			<input
				id="username"
				name="username"
				type="text"
				autocomplete="username"
				value="planner"
				readonly
				tabindex="-1"
			/>
		</div>
		<div class="field">
			<label for="password">Contraseña</label>
			<input
				id="password"
				name="password"
				type="password"
				autocomplete="current-password"
				required
				bind:value={password}
				bind:this={passwordInput}
			/>
		</div>
		<label class="check">
			<input type="checkbox" name="remember" checked />
			Recordarme en este dispositivo
		</label>
		<button type="submit" class="primary" disabled={entering.active}
			><BusyLabel busy={entering.active} idle="Entrar" working="Entrando…" /></button
		>
	</form>
</section>

<style>
	.login {
		max-width: 24rem;
		margin: 2rem auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
	}

	h1 {
		margin: 0.5rem 0 1rem;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		width: 100%;
		text-align: start;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.field label {
		font-weight: 600;
	}

	.field input {
		min-height: 2.75rem;
		padding: 0 0.75rem;
		border: 1px solid var(--control-border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}

	.check {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
	}

	.check input {
		width: 1.25rem;
		height: 1.25rem;
	}
</style>
