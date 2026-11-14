<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<svelte:head>
	<title>Ayuda</title>
</svelte:head>

<h1>Cómo usar el planificador</h1>

<p>
	El planificador propone las cenas y las comidas del fin de semana, organiza el batch cooking del
	domingo (y del miércoles si hace falta) y lleva el congelador. Las recetas, el calendario y la
	lista de la compra viven en Mealie.
</p>

<section aria-labelledby="ayuda-inicio">
	<h2 id="ayuda-inicio">Una vez al principio: <a href={resolve('/ajustes')}>Ajustes</a></h2>
	<ul>
		<li>
			<strong>Familia:</strong> cada miembro con su factor de ración. Cuando los niños coman más, sube
			su número y las cantidades se recalculan.
		</li>
		<li>
			<strong>Reparto semanal:</strong> cuántas comidas de cada tipo (legumbre, pescado, huevo, carne)
			y qué huecos quedan libres. Debe sumar 9.
		</li>
		<li>
			<strong>Variedad:</strong> semanas sin repetir un plato, peso de las favoritas y día de la sesión
			entre semana.
		</li>
	</ul>
</section>

<section aria-labelledby="ayuda-planificar">
	<h2 id="ayuda-planificar">El fin de semana: <a href={resolve('/semana')}>Semana</a></h2>
	<ol>
		<li>Ve a «Semana siguiente» y pulsa <strong>Generar semana</strong>.</li>
		<li>
			Si un plato no convence, pulsa <strong>Cambiar</strong>. Para conservar uno al volver a
			generar, pulsa <strong>Fijar</strong>.
		</li>
		<li>
			Si avisa de que faltan recetas de un tipo, añade recetas en Mealie o ajusta el reparto en
			Ajustes.
		</li>
		<li>
			Pulsa <strong>Confirmar semana</strong>: el plan pasa al calendario de Mealie y se crean las
			listas de la compra de cada sesión.
		</li>
	</ol>
</section>

<section aria-labelledby="ayuda-cocinar">
	<h2 id="ayuda-cocinar">Antes de cocinar: <a href={resolve('/sesiones')}>Sesiones</a></h2>
	<ul>
		<li>
			Qué cocinar en cada sesión, cuántas raciones, qué va al congelador y las notas para el bebé.
		</li>
		<li>La lista de ingredientes, para marcar lo que ya hay en casa.</li>
		<li>
			<strong>Cocinar doble para congelar</strong> en los platos que congelan bien. Después, vuelve a
			Semana y confirma de nuevo para que la lista de la compra lo incluya.
		</li>
	</ul>
</section>

<section aria-labelledby="ayuda-dia">
	<h2 id="ayuda-dia">Día a día</h2>
	<ul>
		<li>
			<a href={resolve('/congelador')}>Congelador</a>: lo que hay congelado. El planificador lo
			propone en semanas siguientes y descuenta las raciones cuando pasa el día en que se comen.
		</li>
		<li>
			Para cocinar, abre la receta en Mealie. Su calendario se puede suscribir desde el móvil.
		</li>
		<li>
			<strong>Los cambios de la semana se hacen aquí</strong> y se vuelven a confirmar: lo que se edita
			directamente en Mealie se sobrescribe.
		</li>
	</ul>
</section>

<style>
	section {
		margin-block: 1.5rem;
	}

	li + li {
		margin-top: 0.5rem;
	}
</style>
